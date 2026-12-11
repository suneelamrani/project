const TELEGRAM_API_BASE_URL = "https://api.telegram.org";

function jsonResponse(res, status, payload) {
  res.status(status).json(payload);
}

function parseRequestBody(body) {
  if (typeof body === "string") {
    return JSON.parse(body);
  }

  return body;
}

function escapeTelegramHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function validateSubmission(body) {
  const name =
    typeof body?.name === "string"
      ? body.name.trim()
      : typeof body?.fullName === "string"
        ? body.fullName.trim()
        : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";

  if (!name || !email || !phone) {
    return {
      error: "Name, email, and phone are required.",
    };
  }

  if (name.length < 2) {
    return {
      error: "Name must contain at least 2 characters.",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      error: "A valid email address is required.",
    };
  }

  if (!/^[0-9\s+().-]{8,20}$/.test(phone)) {
    return {
      error: "A valid phone number is required.",
    };
  }

  return {
    values: { name, email, phone },
  };
}

function formatTelegramMessage({ name, email, phone }) {
  const safeName = escapeTelegramHtml(name);
  const safeEmail = escapeTelegramHtml(email);
  const safePhone = escapeTelegramHtml(phone);

  return [
    "🔔 <b>ANTAI – New Form Submission</b>",
    "",
    `👤 <b>Name:</b> ${safeName}`,
    `📧 <b>Email:</b> <a href="mailto:${safeEmail}">${safeEmail}</a>`,
    `📱 <b>Phone:</b> ${safePhone}`,
    "",
    "📌 <b>Source:</b> ANTAI Website",
    "📊 <b>Status:</b> New Submission",
  ].join("\n");
}

export function createTelegramHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  return async function telegramHandler(req, res) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return jsonResponse(res, 405, {
        success: false,
        error: "Method not allowed.",
      });
    }

    let body;
    try {
      body = parseRequestBody(req.body);
    } catch {
      return jsonResponse(res, 400, {
        success: false,
        error: "Invalid JSON request body.",
      });
    }

    const validation = validateSubmission(body);
    if (validation.error) {
      return jsonResponse(res, 400, {
        success: false,
        error: validation.error,
      });
    }

    const botToken = env.TELEGRAM_BOT_TOKEN;
    const chatId = env.TELEGRAM_CHAT_ID;

    if (!botToken || !chatId) {
      console.error("Telegram environment variables are not configured.");
      return jsonResponse(res, 500, {
        success: false,
        error: "Telegram notifications are not configured.",
      });
    }

    const telegramUrl = `${TELEGRAM_API_BASE_URL}/bot${botToken}/sendMessage`;

    try {
      const telegramResponse = await fetchImpl(telegramUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: formatTelegramMessage(validation.values),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      });

      let telegramResult;
      try {
        telegramResult = await telegramResponse.json();
      } catch {
        console.error("Telegram returned a non-JSON response.");
        return jsonResponse(res, 502, {
          success: false,
          error: "Telegram could not process the notification.",
        });
      }

      if (!telegramResponse.ok || !telegramResult?.ok) {
        console.error("TELEGRAM ERROR:", telegramResult);

        return jsonResponse(res, 502, {
          success: false,
          error: "Telegram notification failed",
          details: telegramResult?.description,
        });
      }

      return jsonResponse(res, 200, {
        success: true,
        message: "Telegram notification sent.",
      });
    } catch (error) {
      console.error("TELEGRAM NETWORK ERROR:", error);

      return jsonResponse(res, 502, {
        success: false,
        error: "Telegram network request failed",
        details: error.message,
      });
    }
  };
}

export default createTelegramHandler();
