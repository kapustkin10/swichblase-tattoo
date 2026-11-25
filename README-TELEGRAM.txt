TELEGRAM FORM SETUP

1. Create a bot via @BotFather and get its token.
2. Find your chat_id (start the bot with /start, then use getUpdates; or add it to a group).
3. Copy telegram-config.example.php to telegram-config.php.
4. Enter bot_token and chat_id. Never put the bot token in frontend JS or commit it publicly.
5. Upload to PHP hosting with HTTPS and PHP cURL enabled.
6. The form sends transparent PNG + name/contact/comment + selected model/part to Telegram.

PHP required; static-only hosting cannot run send-tattoo.php.
