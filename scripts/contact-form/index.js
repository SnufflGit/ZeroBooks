const nodemailer = require("nodemailer");

const SITE_HOST = "book.snuffl.ru";
const SITE_ORIGIN = `https://${SITE_HOST}`;
const SMARTCAPTCHA_VALIDATE_URL = "https://smartcaptcha.cloud.yandex.ru/validate";

function getHeader(headers, name) {
  const entry = Object.entries(headers || {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry ? entry[1] : "";
}

function getClientIp(headers) {
  const forwardedFor = getHeader(headers, "x-forwarded-for");
  return typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "";
}

function makeResponse(statusCode, success, message, headers) {
  return {
    statusCode,
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify({ success, message })
  };
}

function getRequestBody(event) {
  if (event.isBase64Encoded && typeof event.body === "string") {
    return JSON.parse(Buffer.from(event.body, "base64").toString("utf8"));
  }
  if (typeof event.body === "string") return JSON.parse(event.body);
  return event.body && typeof event.body === "object" ? event.body : {};
}

function createHandler({
  env = process.env,
  fetchImpl = fetch,
  createTransport = nodemailer.createTransport
} = {}) {
  return async function handler(event) {
    const origin = getHeader(event.headers, "origin");
    const corsHeaders = {
      "Access-Control-Allow-Origin": SITE_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      Vary: "Origin"
    };

    if (origin !== SITE_ORIGIN) {
      return makeResponse(403, false, "Запрос отклонён.", {});
    }

    const method = event.httpMethod || event.method;
    if (method === "OPTIONS") {
      return { statusCode: 204, headers: corsHeaders, body: "" };
    }
    if (method !== "POST") {
      return makeResponse(405, false, "Метод не поддерживается.", corsHeaders);
    }

    let body;
    try {
      body = getRequestBody(event);
    } catch (error) {
      return makeResponse(400, false, "Некорректный запрос.", corsHeaders);
    }

    const email = typeof body.email === "string" ? body.email.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      !message ||
      message.length > 5000 ||
      !token ||
      token.length > 10000
    ) {
      return makeResponse(400, false, "Проверьте адрес почты и текст сообщения.", corsHeaders);
    }

    const { CONTACT_EMAIL, SMTP_USER, SMTP_PASSWORD, SMARTCAPTCHA_SECRET_KEY } = env;
    if (!CONTACT_EMAIL || !SMTP_USER || !SMTP_PASSWORD || !SMARTCAPTCHA_SECRET_KEY) {
      console.error("Contact form is missing required environment variables.");
      return makeResponse(503, false, "Форма пока не настроена. Пожалуйста, попробуйте позже.", corsHeaders);
    }

    const captchaParameters = new URLSearchParams({
      secret: SMARTCAPTCHA_SECRET_KEY,
      token
    });
    const clientIp = getClientIp(event.headers);
    if (clientIp) captchaParameters.set("ip", clientIp);

    let captchaResponse;
    try {
      captchaResponse = await fetchImpl(SMARTCAPTCHA_VALIDATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: captchaParameters,
        signal: AbortSignal.timeout(5000)
      });
    } catch (error) {
      console.error("Could not reach SmartCaptcha validation:", error.message);
      return makeResponse(502, false, "Не удалось проверить капчу. Попробуйте позже.", corsHeaders);
    }
    if (!captchaResponse.ok) {
      console.error("SmartCaptcha validation returned HTTP", captchaResponse.status);
      return makeResponse(502, false, "Не удалось проверить капчу. Попробуйте позже.", corsHeaders);
    }

    let captchaResult;
    try {
      captchaResult = await captchaResponse.json();
    } catch (error) {
      console.error("Could not parse SmartCaptcha response:", error.message);
      return makeResponse(502, false, "Не удалось проверить капчу. Попробуйте позже.", corsHeaders);
    }
    if (captchaResult.status !== "ok" || captchaResult.host !== SITE_HOST) {
      return makeResponse(403, false, "Проверка не пройдена. Пройдите капчу ещё раз.", corsHeaders);
    }

    const transporter = createTransport({
      host: "smtp.yandex.ru",
      port: 465,
      secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
    try {
      await transporter.sendMail({
        from: SMTP_USER,
        to: CONTACT_EMAIL,
        replyTo: email,
        subject: "Сообщение с сайта ZeroBooks",
        text: `Email: ${email}\n\n${message}`
      });
    } catch (error) {
      console.error("Could not send contact form email through Yandex SMTP:", error.message);
      return makeResponse(502, false, "Не удалось отправить сообщение. Попробуйте позже.", corsHeaders);
    }

    return makeResponse(200, true, "Сообщение отправлено. Спасибо!", corsHeaders);
  };
}

module.exports = {
  handler: createHandler(),
  createHandler
};
