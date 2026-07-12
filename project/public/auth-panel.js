(() => {
    'use strict';

    const app = document.getElementById('app');
    let panelLoaded = false;

    function createLogin() {
        const overlay = document.createElement('div');
        overlay.className = 'auth-screen';
        overlay.id = 'authScreen';
        overlay.innerHTML = `
            <main class="auth-card" aria-labelledby="authTitle">
                <div class="auth-brand" aria-hidden="true">CL</div>
                <p class="auth-kicker">CRESTARLINK · SECURE ACCESS</p>
                <h1 id="authTitle">Вход в панель</h1>
                <p class="auth-description">Введите данные доступа, чтобы открыть центр управления ботами.</p>
                <form id="authForm" novalidate>
                    <label for="authUsername">Логин</label>
                    <input id="authUsername" name="username" type="text" autocomplete="username" required minlength="3" autofocus />
                    <label for="authPassword">Пароль</label>
                    <input id="authPassword" name="password" type="password" autocomplete="current-password" required minlength="8" />
                    <p class="auth-error" id="authError" role="alert" aria-live="polite"></p>
                    <button class="auth-submit" id="authSubmit" type="submit">Войти в панель</button>
                </form>
                <p class="auth-support">Нет доступа? Discord: <strong>_*crestar_*</strong> · Telegram: <strong>@RydykhMatve</strong></p>
            </main>`;
        document.body.appendChild(overlay);

        const form = overlay.querySelector('#authForm');
        const error = overlay.querySelector('#authError');
        const submit = overlay.querySelector('#authSubmit');
        form.addEventListener('submit', async event => {
            event.preventDefault();
            const username = form.elements.username.value.trim();
            const password = form.elements.password.value;
            error.textContent = '';
            if (!username || !password) {
                error.textContent = 'Введите логин и пароль.';
                return;
            }
            submit.disabled = true;
            submit.textContent = 'Проверяем…';
            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST', credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.message || 'Неверный логин или пароль.');

                submit.textContent = 'Открываем панель…';
                window.location.replace('/panel.html?authenticated=1');
                return;
            } catch (requestError) {
                error.textContent = requestError.message || 'Сервер недоступен. Попробуйте ещё раз.';
                form.elements.password.select();
            } finally {
                submit.disabled = false;
                submit.textContent = 'Войти в панель';
            }
        });
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.body.appendChild(script);
        });
    }

    function addUserControls(user) {
        const area = document.querySelector('.topbar-right');
        if (!area || document.getElementById('authLogout')) return;
        const identity = document.createElement('span');
        identity.className = 'auth-identity';
        identity.textContent = user.username;
        const logout = document.createElement('button');
        logout.id = 'authLogout';
        logout.className = 'auth-logout';
        logout.type = 'button';
        logout.textContent = 'Выйти';
        logout.addEventListener('click', async () => {
            logout.disabled = true;
            try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } finally { window.location.reload(); }
        });
        area.append(identity, logout);
    }

    async function showPanel(user) {
        document.getElementById('authScreen')?.remove();
        if (app) app.removeAttribute('aria-hidden');
        document.body.classList.add('auth-ready');
        addUserControls(user);
        if (panelLoaded) return;
        panelLoaded = true;
        try {
            await loadScript('app.js?v=20260713fix2');
            await loadScript('visuals.js?v=20260713fix2');
        } catch (_) {
            panelLoaded = false;
            alert('Не удалось загрузить панель. Обновите страницу.');
        }
    }

    async function initialize() {
        if (app) app.setAttribute('aria-hidden', 'true');
        try {
            const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
            if (!response.ok) throw new Error('not_authenticated');
            const result = await response.json();
            if (app) app.removeAttribute('aria-hidden');
            await showPanel(result.user);
        } catch (_) {
            createLogin();
        }
    }

    initialize();
})();
