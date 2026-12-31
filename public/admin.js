(() => {
  const state = {
    initialized: false,
    participantPage: 0,
    participantQuery: "",
    complaintPage: 0,
    selectedUserId: null,
    treeObjectUrl: null,
    winnerTreeUrls: new Set(),
    registrationOpen: false,
    pendingCompensation: null,
    searchTimer: null
  };

  const byId = (id) => document.getElementById(id);
  const initData = () => window.Telegram?.WebApp?.initData || "";

  async function api(url, method = "GET", body) {
    const response = await fetch(url, {
      method,
      headers: {
        "x-telegram-init-data": initData(),
        ...(body ? { "content-type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = response.headers.get("content-type")?.includes("application/json")
      ? await response.json()
      : null;
    if (!response.ok) {
      throw new Error(data?.message || `Ошибка запроса (${response.status}).`);
    }
    return data;
  }

  function notice(message, isError = false) {
    const element = byId("admin-notice");
    element.textContent = message;
    element.classList.toggle("error", isError);
    element.hidden = false;
  }

  function clearNotice() {
    byId("admin-notice").hidden = true;
  }

  async function confirmAction(message) {
    const telegram = window.Telegram?.WebApp;
    if (telegram && typeof telegram.showConfirm === "function") {
      return new Promise((resolve) => telegram.showConfirm(message, resolve));
    }
    return window.confirm(message);
  }

  function makeRequestId() {
    const cryptoApi = window.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
    if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
      throw new Error("Браузер не поддерживает безопасные запросы. Обнови Telegram и попробуй снова.");
    }
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function makeButton(text, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
  }

  function fullName(user) {
    return [user.firstName, user.lastName].filter(Boolean).join(" ") || "Имя не указано";
  }

  function releaseTreeUrl() {
    if (state.treeObjectUrl) URL.revokeObjectURL(state.treeObjectUrl);
    state.treeObjectUrl = null;
    byId("admin-detail-tree").removeAttribute("src");
  }

  function releaseWinnerTreeUrls() {
    for (const url of state.winnerTreeUrls) URL.revokeObjectURL(url);
    state.winnerTreeUrls.clear();
  }

  async function loadOverview() {
    const data = await api("/api/admin/overview");
    const stats = [
      ["Участники", data.participants],
      ["Активны сегодня", data.activeToday],
      ["Украшенные ёлки", data.decorated],
      ["Заблокированы", data.blocked],
      ["Ждут регистрации", data.pendingRegistration],
      ["Успешные приглашения", data.referrals],
      ["Открытые жалобы", data.openComplaints],
      ["Сертификаты отправлены", data.certificates.sent],
      ["Ошибки доставки", data.certificates.failed]
    ];
    const grid = byId("admin-stat-grid");
    grid.replaceChildren();
    for (const [label, value] of stats) {
      const card = document.createElement("div");
      card.className = "panel admin-stat";
      const number = document.createElement("strong");
      number.textContent = String(value);
      const caption = document.createElement("span");
      caption.textContent = label;
      card.append(number, caption);
      grid.append(card);
    }
    const winnerName = data.winner
      ? (data.winner.username ? `@${data.winner.username}` : `ID ${data.winner.userId}`)
      : "не выбран";
    const winnerCard = document.createElement("div");
    winnerCard.className = "panel admin-stat admin-stat-wide";
    const winnerTitle = document.createElement("strong");
    winnerTitle.textContent = winnerName;
    const winnerLabel = document.createElement("span");
    winnerLabel.textContent = "Победитель конкурса";
    winnerCard.append(winnerTitle, winnerLabel);
    grid.append(winnerCard);

    state.registrationOpen = data.registrationOpen;
    const registration = byId("admin-registration-state");
    registration.textContent = data.registrationOpen ? "Открыта" : "Закрыта";
    const toggle = byId("admin-registration-toggle");
    toggle.textContent = data.registrationOpen ? "Закрыть регистрацию" : "Открыть регистрацию";
    toggle.disabled = false;
  }

  async function loadParticipants() {
    const params = new URLSearchParams({
      q: state.participantQuery,
      page: String(state.participantPage)
    });
    const data = await api(`/api/admin/participants?${params}`);
    state.participantPage = data.page;
    const list = byId("admin-participant-list");
    list.replaceChildren();
    if (!data.participants.length) {
      const empty = document.createElement("p");
      empty.className = "muted small";
      empty.textContent = "Участники не найдены.";
      list.append(empty);
    }
    for (const user of data.participants) {
      const item = document.createElement("article");
      item.className = "admin-list-item";
      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = fullName(user);
      const meta = document.createElement("p");
      meta.className = "muted small";
      meta.textContent = `${user.username ? `@${user.username}` : `ID ${user.userId}`} · ${user.points} б. · ${user.ornamentCount} украш. · ${user.referralCount} приглаш. · ${user.blocked ? "заблокирован" : user.registered ? "участник" : "без регистрации"}`;
      info.append(title, meta);
      item.append(info, makeButton("Карточка", "garland-btn", () => loadParticipant(user.userId)));
      list.append(item);
    }
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    byId("admin-participant-page").textContent = `Страница ${data.page + 1}/${pages} · всего ${data.total}`;
    byId("admin-participant-prev").disabled = data.page <= 0;
    byId("admin-participant-next").disabled = data.page >= pages - 1;
  }

  async function loadParticipant(userId) {
    clearNotice();
    const [data, imageResponse] = await Promise.all([
      api(`/api/admin/participants/${encodeURIComponent(userId)}`),
      fetch(`/api/admin/participants/${encodeURIComponent(userId)}/tree.png`, {
        headers: { "x-telegram-init-data": initData() }
      })
    ]);
    if (!imageResponse.ok) {
      const error = imageResponse.headers.get("content-type")?.includes("application/json")
        ? await imageResponse.json()
        : null;
      throw new Error(error?.message || "Не удалось загрузить ёлку участника.");
    }
    releaseTreeUrl();
    state.treeObjectUrl = URL.createObjectURL(await imageResponse.blob());
    state.selectedUserId = data.participant.userId;
    const user = data.participant;
    byId("admin-detail-name").textContent = fullName(user);
    byId("admin-detail-meta").textContent =
      `${user.username ? `@${user.username}` : `Telegram ID ${user.userId}`} · ${user.points} баллов · ${user.ornamentCount} украшений · ${user.referralCount} приглашений · ${user.blocked ? "заблокирован" : user.registered ? "зарегистрирован" : "не зарегистрирован"}${data.isWinner ? " · ПОБЕДИТЕЛЬ" : ""}`;
    byId("admin-detail-tree").src = state.treeObjectUrl;
    const actions = byId("admin-detail-actions");
    actions.replaceChildren();
    const blockButton = makeButton(
      user.blocked ? "Разблокировать" : "Заблокировать",
      user.blocked ? "garland-btn" : "remove-button",
      async () => {
        const nextState = !user.blocked;
        const verb = nextState ? "заблокировать" : "разблокировать";
        if (!await confirmAction(`Точно ${verb} ${fullName(user)}?`)) return;
        blockButton.disabled = true;
        try {
          await api(`/api/admin/participants/${encodeURIComponent(user.userId)}/block`, "POST", { blocked: nextState });
          notice(nextState ? "Участник заблокирован." : "Участник разблокирован.");
          await Promise.all([loadParticipant(user.userId), loadParticipants(), loadOverview()]);
        } catch (error) {
          blockButton.disabled = false;
          notice(error.message, true);
        }
      }
    );
    actions.append(blockButton);
    byId("admin-participant-detail").hidden = false;
    byId("admin-participant-detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadComplaints() {
    const data = await api(`/api/admin/complaints?page=${state.complaintPage}`);
    state.complaintPage = data.page;
    const list = byId("admin-complaint-list");
    list.replaceChildren();
    if (!data.complaints.length) {
      const empty = document.createElement("p");
      empty.className = "muted small";
      empty.textContent = "Открытых жалоб нет.";
      list.append(empty);
    }
    for (const complaint of data.complaints) {
      const item = document.createElement("article");
      item.className = "admin-list-item admin-complaint";
      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = `#${complaint.id} · ${[complaint.first_name, complaint.last_name].filter(Boolean).join(" ") || "Участник"}${complaint.username ? ` (@${complaint.username})` : ""}`;
      const message = document.createElement("p");
      message.className = "admin-complaint-text";
      message.textContent = complaint.message;
      const date = document.createElement("span");
      date.className = "muted small";
      date.textContent = new Date(complaint.created_at).toLocaleString("ru-RU");
      content.append(title, message, date);
      const close = makeButton("Закрыть жалобу", "garland-btn", async () => {
        if (!await confirmAction(`Закрыть жалобу #${complaint.id}?`)) return;
        close.disabled = true;
        try {
          await api(`/api/admin/complaints/${complaint.id}/resolve`, "POST", {});
          notice(`Жалоба #${complaint.id} закрыта.`);
          await Promise.all([loadComplaints(), loadOverview()]);
        } catch (error) {
          close.disabled = false;
          notice(error.message, true);
        }
      });
      item.append(content, close);
      list.append(item);
    }
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    byId("admin-complaint-page").textContent = `Страница ${data.page + 1}/${pages} · открыто ${data.total}`;
    byId("admin-complaint-prev").disabled = data.page <= 0;
    byId("admin-complaint-next").disabled = data.page >= pages - 1;
  }

  async function loadWinners() {
    releaseWinnerTreeUrls();
    const data = await api("/api/admin/winner-candidates");
    const stateText = byId("admin-winner-state");
    stateText.textContent = data.winner
      ? `Победитель уже выбран${data.winner.username ? `: @${data.winner.username}` : ""}. Повторный выбор закрыт.`
      : "Нажми «Показать ёлку», чтобы спокойно сравнить работы. Выбор победителя нельзя отменить.";
    const list = byId("admin-winner-list");
    list.replaceChildren();
    if (!data.candidates.length) {
      const empty = document.createElement("p");
      empty.className = "muted small";
      empty.textContent = "Нет подходящих оформленных ёлок.";
      list.append(empty);
    }
    for (const user of data.candidates) {
      const item = document.createElement("article");
      item.className = "admin-list-item admin-winner-item";
      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = fullName(user);
      const meta = document.createElement("p");
      meta.className = "muted small";
      meta.textContent = `${user.username ? `@${user.username}` : `ID ${user.userId}`} · ${user.ornamentCount} украшений · ${user.points} баллов`;
      info.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "admin-actions";
      const preview = makeButton("Показать ёлку", "garland-btn", async () => {
        if (image.hidden) {
          preview.disabled = true;
          try {
            const response = await fetch(`/api/admin/participants/${encodeURIComponent(user.userId)}/tree.png`, {
              headers: { "x-telegram-init-data": initData() }
            });
            if (!response.ok) throw new Error("Не удалось загрузить ёлку участника.");
            const url = URL.createObjectURL(await response.blob());
            state.winnerTreeUrls.add(url);
            image.src = url;
            image.hidden = false;
            preview.textContent = "Скрыть ёлку";
          } catch (error) {
            notice(error.message, true);
          } finally {
            preview.disabled = false;
          }
        } else {
          image.hidden = true;
          preview.textContent = "Показать ёлку";
        }
      });
      const image = document.createElement("img");
      image.className = "admin-winner-tree";
      image.alt = `Ёлка: ${fullName(user)}`;
      image.hidden = true;
      actions.append(preview);
      if (!data.winner) {
        const choose = makeButton("Выбрать победителем", "primary-button", async () => {
          if (!await confirmAction(`Выбрать ${fullName(user)} победителем? Это решение нельзя отменить; участникам будет отправлено объявление.`)) return;
          choose.disabled = true;
          try {
            await api("/api/admin/winner", "POST", { userId: user.userId });
            notice(`Победитель выбран: ${fullName(user)}. Объявление участникам отправляется.`);
            await Promise.all([loadWinners(), loadOverview()]);
          } catch (error) {
            choose.disabled = false;
            notice(error.message, true);
          }
        });
        actions.append(choose);
      }
      item.append(info, actions, image);
      list.append(item);
    }
  }

  function showPage(page) {
    for (const section of document.querySelectorAll(".admin-page")) {
      section.hidden = section.id !== `admin-${page}`;
    }
    for (const button of document.querySelectorAll("[data-admin-page]")) {
      button.classList.toggle("active", button.dataset.adminPage === page);
    }
    clearNotice();
    const load = page === "dashboard" ? loadOverview
      : page === "participants" ? loadParticipants
        : page === "complaints" ? loadComplaints
          : page === "winner" ? loadWinners
            : null;
    if (load) load().catch((error) => notice(error.message, true));
  }

  function bindEvents() {
    for (const button of document.querySelectorAll("[data-admin-page]")) {
      button.addEventListener("click", () => showPage(button.dataset.adminPage));
    }
    byId("admin-participant-search").addEventListener("input", () => {
      window.clearTimeout(state.searchTimer);
      state.searchTimer = window.setTimeout(() => {
        state.participantQuery = byId("admin-participant-search").value.trim();
        state.participantPage = 0;
        loadParticipants().catch((error) => notice(error.message, true));
      }, 250);
    });
    byId("admin-participant-prev").addEventListener("click", () => {
      if (state.participantPage > 0) state.participantPage -= 1;
      loadParticipants().catch((error) => notice(error.message, true));
    });
    byId("admin-participant-next").addEventListener("click", () => {
      state.participantPage += 1;
      loadParticipants().catch((error) => notice(error.message, true));
    });
    byId("admin-detail-close").addEventListener("click", () => {
      byId("admin-participant-detail").hidden = true;
      state.selectedUserId = null;
      releaseTreeUrl();
    });
    byId("admin-complaint-prev").addEventListener("click", () => {
      if (state.complaintPage > 0) state.complaintPage -= 1;
      loadComplaints().catch((error) => notice(error.message, true));
    });
    byId("admin-complaint-next").addEventListener("click", () => {
      state.complaintPage += 1;
      loadComplaints().catch((error) => notice(error.message, true));
    });
    byId("admin-registration-toggle").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const nextState = !state.registrationOpen;
      const action = nextState ? "открыть" : "закрыть";
      if (!await confirmAction(`Точно ${action} регистрацию?`)) return;
      button.disabled = true;
      try {
        await api("/api/admin/registration", "POST", { open: nextState });
        notice(nextState ? "Регистрация открыта." : "Регистрация закрыта.");
        await loadOverview();
      } catch (error) {
        button.disabled = false;
        notice(error.message, true);
      }
    });
    byId("admin-compensation-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!state.selectedUserId) return notice("Сначала выбери участника.", true);
      const form = event.currentTarget;
      const amount = Number(byId("admin-compensation-amount").value);
      const reason = byId("admin-compensation-reason").value.trim();
      if (!Number.isSafeInteger(amount) || amount <= 0 || !reason) {
        return notice("Укажи положительное целое количество баллов и причину.", true);
      }
      if (!await confirmAction(`Начислить ${amount} баллов выбранному участнику?`)) return;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const pending = state.pendingCompensation;
        const requestId = pending
          && pending.userId === state.selectedUserId
          && pending.amount === amount
          && pending.reason === reason
          ? pending.requestId
          : makeRequestId();
        state.pendingCompensation = { userId: state.selectedUserId, amount, reason, requestId };
        const result = await api(
          `/api/admin/participants/${encodeURIComponent(state.selectedUserId)}/compensation`,
          "POST",
          { amount, reason, requestId }
        );
        state.pendingCompensation = null;
        form.reset();
        notice(result.duplicate
          ? `Этот запрос уже обработан; повторного начисления не было. Баланс участника: ${result.points}.`
          : result.notificationSent
          ? `Начислено ${amount} баллов. Новые баллы участника: ${result.points}.`
          : `Баллы начислены (${result.points}), но уведомление участнику не доставлено.`);
        await Promise.all([loadParticipant(state.selectedUserId), loadParticipants(), loadOverview()]);
      } catch (error) {
        notice(error.message, true);
      } finally {
        submit.disabled = false;
      }
    });
    byId("admin-promo-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const code = byId("admin-promo-code").value.trim().toUpperCase();
      const points = Number(byId("admin-promo-points").value);
      if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !Number.isSafeInteger(points) || points <= 0) {
        return notice("Проверь код и количество баллов.", true);
      }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const promo = await api("/api/admin/promos", "POST", { code, points });
        form.reset();
        notice(`Промокод ${promo.code} создан на +${promo.points} баллов. Он действует 1 час.`);
      } catch (error) {
        notice(error.message, true);
      } finally {
        submit.disabled = false;
      }
    });
  }

  window.initAdminPanel = async () => {
    byId("admin-panel").hidden = false;
    byId("admin-message").hidden = true;
    if (!state.initialized) {
      state.initialized = true;
      bindEvents();
    }
    showPage("dashboard");
  };
})();
