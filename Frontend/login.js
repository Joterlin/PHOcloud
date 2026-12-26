const byId = (id) => document.getElementById(id);
const authForm = byId("authForm");
const switchAuthMode = byId("switchAuthMode");
const switchAuthPrompt = byId("switchAuthPrompt");
const switchAuthHint = byId("switchAuthHint");
const authTitle = byId("authTitle");
const authIntro = byId("authIntro");
const authButton = byId("authButton");
const backButton = byId("backButton");
const authError = byId("authError");
const authSuccess = byId("authSuccess");
const authSuccessText = byId("authSuccessText");
const devLink = byId("devLink");
const googleAuthBlock = byId("googleAuthBlock");
const googleAuthButton = byId("googleAuthButton");
const emailInput = byId("email");
const passwordInput = byId("password");
const confirmPasswordInput = byId("confirmPassword");
const params = new URLSearchParams(window.location.search);
const requestedNext = params.get("next") || "";
const fragment = new URLSearchParams(window.location.hash.slice(1));
const galleryKeyPattern = /^[A-Za-z0-9_-]{43}$/;
const oauthError = params.get("oauthError") || "";
const PENDING_TRANSFER_CLAIM_KEY = "straclase-pending-transfer-claim";
const PENDING_GALLERY_CLAIM_KEY = "straclase-pending-gallery-claim";
const OAUTH_GALLERY_CLAIM_KEY = "straclase-oauth-gallery-claim";
const validResourceId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
function pendingClaim(key) {
    try {
        const value = localStorage.getItem(key) || "";
        return validResourceId(value) ? value : "";
    } catch {
        return "";
    }
}
const nextClaims = (() => {
    const claims = { transfer: "", gallery: "" };
    if (!requestedNext.startsWith("/") || requestedNext.startsWith("//")
        || requestedNext.includes("\\")) return claims;
    try {
        const nextUrl = new URL(requestedNext, window.location.origin);
        const transfer = nextUrl.searchParams.get("claimTransfer") || "";
        const gallery = nextUrl.searchParams.get("claimGallery") || "";
        if (validResourceId(transfer)) {
            localStorage.setItem(PENDING_TRANSFER_CLAIM_KEY, transfer);
            claims.transfer = transfer;
        }
        if (validResourceId(gallery)) {
            localStorage.setItem(PENDING_GALLERY_CLAIM_KEY, gallery);
            claims.gallery = gallery;
        }
    } catch {}
    return claims;
})();
const privateGalleryId = fragment.get("claimGallery") || "";
const privateGalleryKey = fragment.get("claimKey") || "";
const hasPrivateGalleryLink = validResourceId(privateGalleryId)
    && galleryKeyPattern.test(privateGalleryKey);
if (hasPrivateGalleryLink) {
    try {
        sessionStorage.setItem(`straclase-gallery-save-${privateGalleryId}`, privateGalleryKey);
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.set("next", `/app?claimGallery=${privateGalleryId}`);
        cleanUrl.hash = "";
        history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search);
    } catch {}
}
const savedGalleryClaim = (hasPrivateGalleryLink ? privateGalleryId : "")
    || nextClaims.gallery
    || (oauthError ? recoverOAuthGallery() : "")
    || pendingClaim(PENDING_GALLERY_CLAIM_KEY);
const savedTransferClaim = nextClaims.transfer
    || pendingClaim(PENDING_TRANSFER_CLAIM_KEY);
const safeRequestedNext = requestedNext.startsWith("/") && !requestedNext.startsWith("//")
    && !requestedNext.includes("\\") ? requestedNext : "";
const workspaceTarget = savedGalleryClaim
    ? `/app?claimGallery=${encodeURIComponent(savedGalleryClaim)}`
    : safeRequestedNext
        ? safeRequestedNext
        : savedTransferClaim
            ? `/app?claimTransfer=${encodeURIComponent(savedTransferClaim)}`
            : "/app";
function nextWorkspace({ includePrivateKey = true } = {}) {
    const url = new URL(workspaceTarget, window.location.origin);
    url.searchParams.delete("signupPlan");
    if (includePrivateKey && hasPrivateGalleryLink) {
        const values = new URLSearchParams(url.hash.slice(1));
        values.set("claimKey", privateGalleryKey);
        url.hash = values.toString();
    }
    return url.pathname + url.search + url.hash;
}

function galleryClaimFormData() {
    if (!savedGalleryClaim) return {};
    let key = hasPrivateGalleryLink ? privateGalleryKey : "";
    if (!key) {
        try { key = sessionStorage.getItem(`straclase-gallery-save-${savedGalleryClaim}`) || ""; } catch {}
    }
    return galleryKeyPattern.test(key) ? { claimGallery: savedGalleryClaim, claimKey: key } : {};
}

function recoverOAuthGallery() {
    try {
        const id = sessionStorage.getItem(OAUTH_GALLERY_CLAIM_KEY);
        sessionStorage.removeItem(OAUTH_GALLERY_CLAIM_KEY);
        return validResourceId(id) ? id : "";
    } catch { return ""; }
}

let setupRequired = false;
let googleAuthEnabled = false;
let mode = params.get("mode") || "login";
const accountToken = params.get("token") || "";
let backTargetMode = "login";
let backEmail = "";

function trackSignupStarted() {
    try {
        if (sessionStorage.getItem("straclase-signup-started") === "1") return;
        sessionStorage.setItem("straclase-signup-started", "1");
        window.straclaseAnalytics?.capture("signup_started");
    } catch {
        window.straclaseAnalytics?.capture("signup_started");
    }
}

function setGroup(id, visible, required = visible) {
    const group = byId(id);
    group.hidden = !visible;
    for (const input of group.querySelectorAll("input")) {
        input.disabled = !visible;
        input.required = required;
    }
}

function clearNotices() {
    authError.hidden = true;
    authSuccess.hidden = true;
    devLink.hidden = true;
}

function revealNotice(element) {
    window.requestAnimationFrame(() => {
        element.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
}

function showError(message) {
    authSuccess.hidden = true;
    authError.textContent = message;
    authError.hidden = false;
    revealNotice(authError);
}

function showSuccess(message, link = null) {
    authError.hidden = true;
    authSuccessText.textContent = message;
    authSuccess.hidden = false;
    devLink.hidden = !link;
    if (link) devLink.href = link;
    revealNotice(authSuccess);
}

function configureMode(nextMode, { focus = false } = {}) {
    mode = nextMode;
    clearNotices();
    backTargetMode = "login";
    backEmail = "";
    backButton.textContent = "Volver al acceso";
    switchAuthPrompt.hidden = setupRequired || !["login", "register"].includes(mode);
    const showLoginLink = mode === "register";
    switchAuthHint.textContent = showLoginLink ? "¿Ya tienes cuenta?" : "¿No tienes cuenta?";
    switchAuthMode.textContent = showLoginLink ? "Iniciar sesión" : "Crear cuenta";
    const switchUrl = new URL(window.location.href);
    switchUrl.searchParams.delete("token");
    switchUrl.searchParams.delete("signupPlan");
    switchUrl.searchParams.delete("oauthError");
    if (savedGalleryClaim) switchUrl.searchParams.set("next", `/app?claimGallery=${savedGalleryClaim}`);
    if (showLoginLink) switchUrl.searchParams.delete("mode");
    else switchUrl.searchParams.set("mode", "register");
    switchAuthMode.href = switchUrl.pathname + switchUrl.search + switchUrl.hash;
    googleAuthBlock.hidden = !googleAuthEnabled
        || !["login", "register"].includes(mode)
        || setupRequired;
    googleAuthButton.href = `/auth/google?next=${encodeURIComponent(nextWorkspace({
        includePrivateKey: false
    }))}`;
    byId("googleLegal").hidden = mode !== "register";
    backButton.hidden = ["login", "register", "setup", "verify"].includes(mode);
    byId("termsText").hidden = mode !== "register";
    byId("acceptTerms").disabled = mode !== "register";
    byId("acceptTerms").required = mode === "register";
    setGroup("displayNameGroup", mode === "register");
    setGroup("emailGroup", ["login", "register", "setup", "forgot", "resend"].includes(mode));
    setGroup("passwordGroup", ["login", "register", "setup", "reset"].includes(mode));
    setGroup("confirmPasswordGroup", ["register", "setup", "reset"].includes(mode));
    byId("forgotButton").hidden = mode !== "login";
    passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
    if (mode === "login") passwordInput.removeAttribute("minlength");
    else passwordInput.minLength = 10;

    const content = {
        login: ["Iniciar sesión", "", "Iniciar sesión"],
        register: ["Crear cuenta", "", "Crear cuenta"],
        setup: ["Crea tu cuenta", "", "Crear cuenta"],
        forgot: ["Recupera tu contraseña", "Te enviaremos un enlace.", "Enviar enlace"],
        resend: ["Reenviar verificación", "", "Reenviar"],
        reset: ["Nueva contraseña", "Mínimo 10 caracteres.", "Guardar"],
        verify: ["Verificando tu correo…", "", ""]
    }[mode] || null;
    if (!content) return configureMode("login");
    [authTitle.textContent, authIntro.textContent, authButton.textContent] = content;
    authIntro.hidden = !content[1];
    authButton.hidden = mode === "verify";
    if (focus) authTitle.focus();
    if (mode === "verify") verifyEmail();
}

async function request(url, body) {
    let response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(30_000)
        });
    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new Error("Straclase tardó demasiado en responder. Comprueba tu conexión y vuelve a intentarlo.");
        }
        throw new Error("No se pudo conectar con Straclase. Vuelve a intentarlo.");
    }
    const contentType = response.headers.get("Content-Type") || "";
    const data = contentType.includes("application/json")
        ? await response.json().catch(() => ({}))
        : {};
    if (!response.ok) {
        const error = new Error(data.error || "No se pudo completar la solicitud");
        Object.assign(error, data);
        throw error;
    }
    return data;
}

async function verifyEmail() {
    if (!accountToken) {
        showError("El enlace de verificación no es válido");
        backButton.hidden = false;
        return;
    }
    try {
        const data = await request("/auth/verify-email", { token: accountToken });
        if (data.authenticated && data.analyticsDistinctId) {
            await window.straclaseAnalytics?.identify(data.analyticsDistinctId);
            await window.straclaseAnalytics?.capture("signup_completed");
            await window.straclaseAnalytics?.capture("login_completed");
        }
        showSuccess(data.authenticated
            ? "Correo confirmado. Abriendo tu espacio…"
            : data.message);
        if (data.authenticated) {
            window.setTimeout(() => window.location.replace(nextWorkspace()), 600);
        } else {
            backButton.hidden = false;
        }
    } catch (error) {
        showError(error.message);
        backButton.hidden = false;
    }
}

switchAuthMode.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || authButton.disabled) return;
    event.preventDefault();
    history.pushState({}, "", switchAuthMode.href);
    passwordInput.value = "";
    confirmPasswordInput.value = "";
    configureMode(mode === "register" ? "login" : "register", { focus: true });
});
window.addEventListener("popstate", () => {
    const destinationMode = new URLSearchParams(location.search).get("mode");
    if (!setupRequired && (!destinationMode || destinationMode === "register")) {
        passwordInput.value = "";
        confirmPasswordInput.value = "";
        configureMode(destinationMode === "register" ? "register" : "login");
    }
});
byId("forgotButton").addEventListener("click", () => configureMode("forgot", { focus: true }));
googleAuthButton.addEventListener("click", () => {
    if (mode === "register") trackSignupStarted();
    if (savedGalleryClaim) {
        try { sessionStorage.setItem(OAUTH_GALLERY_CLAIM_KEY, savedGalleryClaim); } catch {}
    }
});
backButton.addEventListener("click", () => {
    if (mode === "verify" || mode === "reset") {
        const url = new URL(window.location.href);
        for (const key of ["mode", "token", "signupPlan"]) url.searchParams.delete(key);
        history.replaceState({}, "", url.pathname + url.search);
    }
    const target = backTargetMode;
    const email = backEmail;
    configureMode(target, { focus: true });
    if (email) emailInput.value = email;
});

authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (authButton.disabled) return;
    clearNotices();
    if (!authForm.reportValidity()) return;
    if (["register", "setup", "reset"].includes(mode)
        && passwordInput.value !== confirmPasswordInput.value) {
        showError("Las contraseñas no coinciden");
        return;
    }
    authButton.disabled = true;
    const previousText = authButton.textContent;
    authButton.textContent = "Procesando…";
    try {
        if (mode === "login") {
            const data = await request("/auth/login", {
                email: emailInput.value.trim(),
                password: passwordInput.value
            });
            await window.straclaseAnalytics?.identify(data.analyticsDistinctId);
            await window.straclaseAnalytics?.capture("login_completed");
            window.location.replace(nextWorkspace());
            return;
        }
        if (mode === "setup") {
            await request("/auth/setup", {
                email: emailInput.value.trim(),
                password: passwordInput.value
            });
            window.location.replace(nextWorkspace());
            return;
        }
        if (mode === "register") {
            trackSignupStarted();
            const data = await request("/auth/register", {
                displayName: byId("displayName").value.trim(),
                email: emailInput.value.trim(),
                password: passwordInput.value,
                acceptTerms: byId("acceptTerms").checked,
                ...galleryClaimFormData()
            });
            showSuccess(data.message, data.devLink);
            authForm.reset();
            return;
        }
        if (mode === "forgot" || mode === "resend") {
            const data = await request(
                mode === "forgot" ? "/auth/forgot-password" : "/auth/resend-verification",
                {
                    email: emailInput.value.trim(),
                    ...(mode === "resend" ? galleryClaimFormData() : {})
                }
            );
            showSuccess(data.message, data.devLink);
            return;
        }
        if (mode === "reset") {
            const data = await request("/auth/reset-password", {
                token: accountToken,
                password: passwordInput.value
            });
            showSuccess(data.message);
            backButton.hidden = false;
        }
    } catch (error) {
        showError(error.message);
        if (error.verificationRequired) {
            backButton.hidden = false;
            backButton.textContent = "Reenviar verificación";
            backTargetMode = "resend";
            backEmail = error.email || "";
        }
    } finally {
        authButton.disabled = false;
        authButton.textContent = previousText;
    }
});

async function initialize() {
    const initialMode = mode;
    if (initialMode !== "verify") configureMode(initialMode);
    try {
        const response = await fetch("/auth/status", { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error("No se pudo consultar la sesión");
        const status = await response.json();
        if (status.authenticated && initialMode !== "verify") return window.location.replace(nextWorkspace());
        setupRequired = status.setupRequired;
        googleAuthEnabled = status.googleAuthEnabled === true;
        configureMode(setupRequired && initialMode !== "verify" ? "setup" : mode);
        if (oauthError) showError(oauthError);
    } catch {
        if (mode === "verify") configureMode("verify");
        else showError("No se pudo consultar tu sesión. Puedes intentar entrar de nuevo.");
    } finally {
        authButton.disabled = false;
    }
}

initialize();
