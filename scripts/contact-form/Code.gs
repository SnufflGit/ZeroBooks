// Set CONTACT_EMAIL and RECAPTCHA_SECRET in Apps Script project properties.
// Deploy as a web app that executes as you, then allow anyone to access it.
const SITE_HOST = "book.snuffl.ru";

function doPost(event) {
  const parameters = event && event.parameter ? event.parameter : {};
  const name = (parameters.name || "").trim();
  const email = (parameters.email || "").trim();
  const message = (parameters.message || "").trim();
  const token = (parameters["g-recaptcha-response"] || "").trim();
  const properties = PropertiesService.getScriptProperties();
  const recipient = properties.getProperty("CONTACT_EMAIL");
  const captchaSecret = properties.getProperty("RECAPTCHA_SECRET");

  if (!recipient || !captchaSecret) {
    console.error("Contact form is missing CONTACT_EMAIL or RECAPTCHA_SECRET script properties.");
    return renderResult("Форма пока не настроена. Пожалуйста, свяжитесь с владельцем сайта другим способом.");
  }

  if (
    !name ||
    name.length > 100 ||
    /[\r\n]/.test(name) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    !message ||
    message.length > 5000 ||
    !token
  ) {
    return renderResult("Не удалось отправить сообщение. Проверьте заполнение полей и попробуйте ещё раз.");
  }

  let verification;
  try {
    verification = UrlFetchApp.fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "post",
      payload: {
        secret: captchaSecret,
        response: token
      },
      muteHttpExceptions: true
    });
  } catch (error) {
    console.error("Could not reach reCAPTCHA verification: " + error);
    return renderResult("Не удалось проверить защиту от ботов. Попробуйте позже.");
  }
  if (verification.getResponseCode() !== 200) {
    console.error("reCAPTCHA verification returned HTTP " + verification.getResponseCode());
    return renderResult("Не удалось проверить защиту от ботов. Попробуйте позже.");
  }

  let captchaResult;
  try {
    captchaResult = JSON.parse(verification.getContentText());
  } catch (error) {
    console.error("Could not parse reCAPTCHA verification response: " + error);
    return renderResult("Не удалось проверить защиту от ботов. Попробуйте позже.");
  }
  if (!captchaResult.success || captchaResult.hostname !== SITE_HOST) {
    return renderResult("Проверка не пройдена. Обновите страницу и попробуйте ещё раз.");
  }

  const emailKey = Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email.toLowerCase())
  );
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  try {
    if (!lock.tryLock(5000)) {
      return renderResult("Сервис занят. Подождите немного и попробуйте ещё раз.");
    }
    if (cache.get(emailKey)) {
      return renderResult("Сообщение с этого адреса уже недавно отправлялось. Попробуйте позже.");
    }
    MailApp.sendEmail({
      to: recipient,
      replyTo: email,
      subject: "Сообщение с сайта ZeroBooks",
      body: "Имя: " + name + "\nEmail: " + email + "\n\n" + message
    });
    cache.put(emailKey, "sent", 60);
  } catch (error) {
    console.error("Could not send contact form email: " + error);
    return renderResult("Не удалось отправить сообщение. Попробуйте позже.");
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }

  return renderResult("Сообщение отправлено. Спасибо!");
}

function renderResult(message) {
  const page = HtmlService.createHtmlOutput(
    '<!doctype html><html lang="ru"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Форма обратной связи</title>' +
    '<body style="margin:0;padding:32px;background:#111;color:#fff;font:16px sans-serif">' +
    '<main style="max-width:560px;margin:10vh auto;padding:24px;border:1px solid #555;border-radius:12px">' +
    '<p>' + message + '</p><a style="color:#fff" href="https://' + SITE_HOST + '/">Вернуться на сайт</a>' +
    '</main></body></html>'
  );
  return page.setTitle("Форма обратной связи");
}
