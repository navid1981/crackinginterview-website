(() => {
    'use strict';

    // Supabase redirects the desktop app's recovery email here using the implicit flow.
    // Keep only the short-lived access token in memory. Never persist or refresh it.
    function readRecoveryToken() {
        const params = new URLSearchParams(location.hash.slice(1));
        history.replaceState(null, '', location.pathname);
        if (params.get('type') !== 'recovery' || params.has('error') || params.has('error_code')) return null;
        const expires = Number(params.get('expires_at'));
        if (expires && expires <= Date.now() / 1000) return null;
        return params.get('access_token');
    }

    let token = readRecoveryToken();
    const endpoint = 'https://uudwpcjxbwtszhhcgybj.supabase.co/auth/v1/user';
    // Public Supabase anon key, shared with the desktop client.
    const apikey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV1ZHdwY2p4Ynd0c3poaGNneWJqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ5MTAzMDksImV4cCI6MjA4MDQ4NjMwOX0.wKsiXAAK3q2pQdR8UGT7gXeBsXUDki-YAuB0CtJ9ZUI';

    function request(password) {
        return fetch(endpoint, {
            method: password === undefined ? 'GET' : 'PUT',
            headers: { apikey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: password === undefined ? undefined : JSON.stringify({ password }),
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
        });
    }

    document.addEventListener('DOMContentLoaded', async () => {
        const form = document.querySelector('form');
        const title = document.getElementById('title');
        const message = document.getElementById('message');
        const password = document.getElementById('password');
        const confirm = document.getElementById('confirm');
        const show = document.getElementById('show');
        const error = document.getElementById('error');
        const submit = form.querySelector('button');

        function finish(heading, description) {
            token = null;
            form.reset();
            form.hidden = true;
            title.textContent = heading;
            message.textContent = description;
            title.focus();
        }

        function invalidLink() {
            finish('This link is invalid or expired', 'Open CrackingInterview, select Forgot Password, and request a new link. Use the most recent email.');
        }

        if (!token) return invalidLink();
        try {
            const response = await request();
            if ([400, 401, 403, 404].includes(response.status)) return invalidLink();
            if (!response.ok) throw new Error();
            const user = await response.json();
            if (!user.email) return invalidLink();
            message.textContent = `Choose a new password for ${user.email}. Use at least 8 characters.`;
        } catch {
            return finish('Couldn’t check your link', 'Check your connection and reopen the link from your email.');
        }

        show.addEventListener('change', () => {
            password.type = confirm.type = show.checked ? 'text' : 'password';
        });
        form.addEventListener('input', () => { error.textContent = ''; });
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (!token || submit.disabled) return;
            if (password.value.length < 8) {
                error.textContent = 'Use at least 8 characters.';
                return password.focus();
            }
            if (password.value !== confirm.value) {
                error.textContent = 'The passwords don’t match. Please check both fields.';
                return confirm.focus();
            }
            error.textContent = '';
            submit.disabled = password.readOnly = confirm.readOnly = true;
            submit.textContent = 'Updating…';
            try {
                const response = await request(password.value);
                if (response.ok) {
                    return finish('Password updated', 'Return to the CrackingInterview desktop app and sign in with your new password. You can close this tab.');
                }
                const { error_code: code } = await response.json().catch(() => ({}));
                if (code === 'same_password') {
                    error.textContent = 'Choose a password different from your current one.';
                } else if (code === 'weak_password' || response.status === 422) {
                    error.textContent = 'Choose a stronger password with a mix of letters, numbers and symbols.';
                } else if ([400, 401, 403, 404].includes(response.status)) {
                    return invalidLink();
                } else if (response.status === 429) {
                    error.textContent = 'Too many attempts. Wait a few minutes before trying again.';
                } else {
                    error.textContent = 'Couldn’t update your password. Please try again.';
                }
            } catch {
                error.textContent = 'Couldn’t confirm the update. Check your connection and try signing in with the new password.';
            } finally {
                submit.disabled = password.readOnly = confirm.readOnly = false;
                submit.textContent = 'Update password';
            }
        });
        form.hidden = false;
    });
})();
