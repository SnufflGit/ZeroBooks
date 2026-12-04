const assert = require("node:assert/strict");
const test = require("node:test");
const { createHandler } = require("../index");

const origin = "https://book.snuffl.ru";
const environment = {
  CONTACT_EMAIL: "owner@example.com",
  SMTP_USER: "sender@yandex.ru",
  SMTP_PASSWORD: "app-password",
  SMARTCAPTCHA_SECRET_KEY: "captcha-secret"
};
const validBody = {
  email: "reader@example.com",
  message: "Здравствуйте!",
  token: "smartcaptcha-token"
};

function makeEvent({ method = "POST", requestOrigin = origin, body = validBody } = {}) {
  return {
    httpMethod: method,
    headers: { origin: requestOrigin, "x-forwarded-for": "192.0.2.1" },
    body: JSON.stringify(body)
  };
}

test("preflight responds with the site's CORS policy", async () => {
  const handler = createHandler({ env: {}, fetchImpl: async () => assert.fail("unexpected fetch") });
  const response = await handler(makeEvent({ method: "OPTIONS" }));

  assert.equal(response.statusCode, 204);
  assert.equal(response.headers["Access-Control-Allow-Origin"], origin);
});

test("requests from other origins are rejected", async () => {
  const handler = createHandler({ env: environment, fetchImpl: async () => assert.fail("unexpected fetch") });
  const response = await handler(makeEvent({ requestOrigin: "https://attacker.example" }));

  assert.equal(response.statusCode, 403);
});

test("a verified captcha sends the email through Yandex SMTP", async () => {
  let sentMessage;
  const handler = createHandler({
    env: environment,
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://smartcaptcha.cloud.yandex.ru/validate");
      assert.equal(options.method, "POST");
      assert.equal(new URLSearchParams(options.body).get("ip"), "192.0.2.1");
      return { ok: true, json: async () => ({ status: "ok", host: "book.snuffl.ru" }) };
    },
    createTransport: (options) => {
      assert.equal(options.host, "smtp.yandex.ru");
      assert.equal(options.port, 465);
      return { sendMail: async (message) => { sentMessage = message; } };
    }
  });
  const response = await handler(makeEvent());

  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).success, true);
  assert.equal(sentMessage.to, environment.CONTACT_EMAIL);
  assert.equal(sentMessage.replyTo, validBody.email);
});

test("a rejected captcha does not send an email", async () => {
  const handler = createHandler({
    env: environment,
    fetchImpl: async () => ({ ok: true, json: async () => ({ status: "failed" }) }),
    createTransport: () => assert.fail("email must not be sent")
  });
  const response = await handler(makeEvent());

  assert.equal(response.statusCode, 403);
  assert.equal(JSON.parse(response.body).success, false);
});
