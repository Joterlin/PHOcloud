const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { photoWidths } = require("../public/photo-layout");

const root = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

test("la personalización muestra una galería viva y no expone el valor mágico cero", () => {
    const html = read("Frontend/index.html");
    const script = read("Frontend/script.js");
    const css = read("Frontend/style.css");
    assert.match(html, /id="editGalleryLivePreview"/);
    assert.match(html, /id="editLivePhotoGrid"/);
    assert.match(html, /VISTA PREVIA EN TIEMPO REAL/);
    assert.doesNotMatch(html, /0 permite seleccionar sin límite|Usa 0 si/);
    assert.match(html, /id="editSelectionLimit" type="number" min="1"/);
    assert.match(script, /function updateEditGalleryPreview\(\)/);
    assert.match(script, /galleryLifetimeDays/);
    assert.match(script, /function enhanceGalleryEditor\(\)/);
    assert.match(script, /data-edit-panel-target="cover"/);
    assert.match(script, /data-edit-preview-device="mobile"/);
    assert.match(script, /id="editCoverZoomValue"/);
    assert.match(script, /editCoverPreviewImage"\)\.addEventListener\("pointerdown"/);
    assert.match(script, /function selectEditPreviewDevice/);
    assert.match(script, /editResponsiveDesign/);
    assert.match(script, /editLivePhotosSignature/);
    assert.match(script, /galleryThemePresets/);
    assert.match(script, /applyGalleryThemePreset/);
    assert.match(script, /data-gallery-theme="editorial"/);
    assert.match(script, /layout\.insertBefore\(previewStage, controls\)/);
    assert.match(script, /data-edit-cover-style="immersive"/);
    assert.match(script, /editPreviewOriginalAction/);
    assert.match(script, /editPreviewFavoriteNotice/);
    assert.match(script, /scaleInput\.type = "number"/);
    assert.match(script, /editLiveLogo"\)\.addEventListener\("pointerdown"/);
    assert.match(script, /setEditSaveState\(true\)/);
    assert.match(css, /\.gallery-editor-layout/);
    assert.match(css, /\.gallery-preview-viewport\[data-preview-device=mobile\]/);
    assert.match(css, /#editCoverPreviewImage\.is-draggable/);
    assert.match(css, /\.cover-transform-controls/);
    assert.match(css, /\.gallery-theme-grid/);
    assert.match(css, /grid-template-columns:108px minmax\(520px,1fr\) 350px/);
    assert.match(html, /id="editBackgroundMode"/);
    assert.match(html, /id="editBackgroundColor2"/);
    assert.match(html, /id="editTextColor"/);
    assert.doesNotMatch(script, /id="editCoverFocalPoint"/);
    assert.match(html, /<option value="1">Durante 1 día<\/option>[\s\S]*<option value="7">Durante 7 días<\/option>/);
    assert.match(html, /id="upgradeGalleryDuration"/);
    assert.match(script, /\{ plan: "professional" \}/);
    assert.match(script, /function expiryChoiceForDate\(value\)/);
    assert.match(css, /\.edit-live-photo img\s*\{[^}]*height:\s*auto;[^}]*object-fit:\s*contain/);
    assert.match(css, /data-gallery-style=grid[^}]+[\s\S]*?var\(--photo-layout-width/);
});

test("las filas distribuyen retratos y panorámicas con su proporción y orden originales", () => {
    const widths = photoWidths([1.5, 2 / 3, 2 / 3, 1.5, 3], 800, 12, 220);
    assert.equal(widths.length, 5);
    assert.ok(widths[0] > widths[1]);
    assert.ok(Math.abs(widths[0] / 1.5 - widths[1] / (2 / 3)) < 0.01);
    assert.ok(Math.abs(widths[1] - widths[2]) < 0.01);
    assert.ok(Math.abs(widths[0] + widths[1] + widths[2] + widths[3] + 36 - 800) < 1);
    assert.ok(widths[4] > 655 && widths[4] <= 660);
    assert.ok(photoWidths([5], 320, 8, 120)[0] <= 320);
    assert.deepEqual(photoWidths([], 800, 12, 220), []);

    const css = read("public/gallery.css");
    assert.match(css, /\.photo-card img, \.photo-card video \{[^}]*height: auto;[^}]*object-fit: contain/);
    assert.doesNotMatch(css, /\.photo-card (?:img|video)[^{}]*\{[^}]*object-fit: cover/);
});

test("la marca pública de las galerías no usa una placa", () => {
    const galleryCss = read("public/gallery.css");
    assert.doesNotMatch(galleryCss, /\.brand:has\(img:not\(\[hidden\]\)\) #brandText/);
    const brandPlate = galleryCss.match(/\.brand-plate \{([^}]+)\}/)?.[1] || "";
    assert.ok(brandPlate);
    assert.doesNotMatch(brandPlate, /border:|background:|box-shadow:/);
});

test("Straclase se presenta y funciona únicamente como plataforma de galerías", () => {
    const dashboard = read("Frontend/index.html");
    const dashboardScript = read("Frontend/script.js");
    const home = read("public/home.html");
    const gallery = read("public/gallery.html");
    const server = read("Backend/server.js");
    assert.doesNotMatch(dashboard, /id="showHome"|TU ESPACIO DE TRABAJO|ACTIVIDAD RECIENTE/);
    assert.match(dashboard, /style\.css\?v=[^"\s]+/);
    assert.match(dashboard, /script\.js\?v=[^"\s]+/);
    assert.match(dashboard, /class="product-switch"[^>]+hidden/);
    assert.match(dashboard, /id="galleryCreator" class="creator-card"/);
    assert.match(dashboard, /id="transferCreator"[^>]+hidden/);
    assert.match(dashboard, /id="transfersPanel" hidden/);
    assert.doesNotMatch(dashboard, /id="workspaceBrandButton"|id="workspaceAccountButton"/);
    assert.match(dashboardScript, /const selected = "galleries"/);
    assert.match(dashboardScript, /transferCreator\.hidden = true/);
    assert.match(home, /Galerías profesionales para fotógrafos/);
    assert.doesNotMatch(home, /Crear mi primera galería|hero-copy|Laura & Daniel/);
    assert.match(home, /id="quickGalleryForm"/);
    assert.match(home, /id="quickGalleryFiles"[\s\S]*id="quickGalleryName"[\s\S]*id="quickGallerySubmit"/);
    assert.match(home, /id="quickGalleryName"[^>]+maxlength="80">/);
    assert.match(home, /id="quickExampleImage" src="\/assets\/straclase-costa\.jpg"/);
    assert.ok(fs.statSync(path.join(root, "public/assets/straclase-costa.jpg")).size > 0);
    assert.doesNotMatch(dashboard, /Laura y Daniel|PASO 0[12]|id="clientEmail"/);
    assert.match(home, /Guardar en mi espacio/);
    const homeScript = read("public/home.js");
    assert.match(homeScript, /claimKey: created\.saveKey/);
    assert.match(homeScript, /fetch\("\/galleries\/guest\/recover"/);
    assert.match(homeScript, /guest_gallery_completed/);
    assert.match(server, /app\.get\("\/guest-gallery-capabilities"/);
    assert.match(server, /app\.post\("\/galleries\/:galleryId\/claim"/);
    assert.match(server, /allowGalleryCreator/);
    assert.doesNotMatch(home, /transferencia|Enviar archivos|24 horas/i);
    assert.doesNotMatch(read("Frontend/login.html"), /Enviar sin cuenta|\/enviar/);
    assert.match(server, /STRACLASE_ENABLE_LEGACY_TRANSFERS === "true"/);
    assert.match(server, /code: "TRANSFERS_RETIRED"/);
    assert.match(server, /app\.get\(\["\/enviar", "\/send"\][^\n]+redirect\(301, "\/"\)/);
    assert.match(gallery, /Galería creada con <a href="\/">Straclase<\/a>/);
    assert.match(gallery, /data-gallery-view="compact"/);
    assert.match(gallery, /data-gallery-view="standard"/);
    assert.match(gallery, /data-gallery-view="large"/);
    assert.match(read("public/gallery.js"), /straclase-gallery-view/);
});

function runHomePreview(t, { reduceMotion = false } = {}) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const makeElement = () => Object.assign(new EventTarget(), {
        value: "",
        dataset: {},
        getAttribute(name) { return this[name]; },
        setAttribute(name, value) { this[name] = value; },
        classList: { toggle() {} },
        replaceChildren() {},
        appendChild() {},
        focus() {}
    });
    const elements = new Map();
    const document = Object.assign(new EventTarget(), {
        hidden: false,
        createElement: makeElement,
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, makeElement());
            return elements.get(id);
        }
    });
    const get = (name) => document.getElementById(`quick${name}`);
    const motion = Object.assign(new EventTarget(), { matches: reduceMotion });
    const image = get("ExampleImage");
    const stage = get("ExampleStage");
    const steps = ["cover", "photos", "viewer"].map((demoTarget) => {
        const button = makeElement();
        button.dataset.demoTarget = demoTarget;
        return button;
    });
    let updateVisibility;
    get("ExampleControls").querySelectorAll = () => steps;
    stage.dataset.demoStep = "cover";
    image.src = "/assets/straclase-costa.jpg";
    get("GalleryResult").hidden = true;
    vm.runInNewContext(read("public/home.js"), {
        document, setTimeout, clearTimeout,
        window: {
            matchMedia: () => motion,
            IntersectionObserver: class {
                constructor(onChange) { updateVisibility = onChange; }
                observe() {}
            }
        },
        URL: { createObjectURL: () => "blob:cover", revokeObjectURL() {} },
        fetch: async () => ({ status: 204, ok: false })
    });
    return { get, image, stage, steps, document, motion, updateVisibility };
}

test("la demo recorre portada, fotos y visor cuando es visible", (t) => {
    const { get, stage, steps, document, updateVisibility } = runHomePreview(t);
    const pause = get("ExamplePause");
    assert.equal(pause.hidden, false);
    t.mock.timers.tick(10000);
    assert.equal(stage.dataset.demoStep, "cover");

    updateVisibility([{ intersectionRatio: 1 }]);
    for (const step of ["photos", "viewer", "cover"]) {
        t.mock.timers.tick(4600);
        assert.equal(stage.dataset.demoStep, step);
        assert.equal(steps.find((button) => button.dataset.demoTarget === step)["aria-pressed"], "true");
    }

    pause.dispatchEvent(new Event("click"));
    assert.equal(pause.textContent, "Reanudar");
    t.mock.timers.tick(14000);
    assert.equal(stage.dataset.demoStep, "cover");
    pause.dispatchEvent(new Event("click"));
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    t.mock.timers.tick(14000);
    assert.equal(stage.dataset.demoStep, "cover");
    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    t.mock.timers.tick(4600);
    assert.equal(stage.dataset.demoStep, "photos");
});

test("la demo permite recorrerla sin animación y se oculta al elegir una foto", (t) => {
    const { get, image, stage, steps, motion, updateVisibility } = runHomePreview(t, { reduceMotion: true });
    updateVisibility([{ intersectionRatio: 1 }]);
    assert.ok(get("ExamplePause").hidden);
    t.mock.timers.tick(14000);
    assert.equal(stage.dataset.demoStep, "cover");
    steps[2].dispatchEvent(new Event("click"));
    assert.equal(stage.dataset.demoStep, "viewer");

    motion.matches = false;
    motion.dispatchEvent(new Event("change"));
    assert.equal(get("ExamplePause").textContent, "Reanudar");
    const input = get("GalleryFiles");
    input.files = [{ name: "retrato.jpg", size: 1024 }];
    input.dispatchEvent(new Event("change"));
    t.mock.timers.tick(14000);
    assert.equal(image.src, "blob:cover");
    assert.equal(get("ExampleLabel").textContent, "Tu galería");
    assert.ok(get("ExampleCaption").hidden);
    assert.equal(stage.dataset.demoStep, "cover");

    get("ClearFiles").dispatchEvent(new Event("click"));
    assert.equal(image.src, "/assets/straclase-costa.jpg");
    assert.equal(get("ExampleCaption").hidden, false);
    get("ExamplePause").dispatchEvent(new Event("click"));
    t.mock.timers.tick(4600);
    assert.equal(stage.dataset.demoStep, "photos");
});

test("el registro y el acceso usan únicamente el correo electrónico", () => {
    const login = read("Frontend/login.html");
    const loginScript = read("Frontend/login.js");
    const loginCss = read("Frontend/login.css");
    const dashboardScript = read("Frontend/script.js");
    assert.doesNotMatch(login, /id="username"|id="usernamePrefix"|Nombre de usuario/);
    assert.match(login, /id="email" type="email"/);
    assert.match(login, /id="googleAuthButton"[^>]+href="\/auth\/google"/);
    assert.match(login, /Continuar con Google/);
    assert.match(login, /aceptas los/);
    assert.match(login, /login\.css\?v=[^"\s]+/);
    assert.match(login, /login\.js\?v=[^"\s]+/);
    assert.doesNotMatch(loginScript, /username|@usuario|RESERVED_USERNAMES/);
    assert.match(loginScript, /email: emailInput\.value\.trim\(\)/);
    assert.match(loginScript, /status\.googleAuthEnabled === true/);
    assert.match(loginScript, /oauthError/);
    assert.doesNotMatch(login, /GOOGLE_CLIENT_SECRET|GOCSPX_/);
    assert.match(loginScript, /AbortSignal\.timeout\(30_000\)/);
    assert.match(loginScript, /Straclase tardó demasiado en responder/);
    assert.match(loginScript, /scrollIntoView\(\{ behavior: "smooth", block: "nearest" \}\)/);
    assert.match(loginCss, /\.notice\.error/);
    assert.match(login, /id="email" type="email"[\s\S]*id="password" type="password"[\s\S]*id="authButton"[^>]+>Iniciar sesión/);
    assert.match(login, /id="authButton"[\s\S]*class="auth-switch"[\s\S]*href="\/login\?mode=register">Crear cuenta/);
    assert.doesNotMatch(login, /Elige tu plan|signup-plans|[\d,]+\s*€/);
    assert.doesNotMatch(loginScript, /signupBilling|updateSignupPlans|checkout-session/);
    assert.doesNotMatch(dashboardScript, /accountData\.username/);
});

test("la identidad Straclase usa la figura desplazada sin invadir marcas de clientes", () => {
    const pages = [
        "Frontend/index.html",
        "Frontend/login.html",
        "public/home.html",
        "public/gallery.html",
        "public/transfer.html",
        "public/privacy.html",
        "public/terms.html"
    ];
    for (const page of pages) {
        const html = read(page);
        assert.match(html, /\/assets\/straclase-icon-96\.png/);
        assert.match(html, /\/assets\/straclase-favicon\.svg/);
        assert.match(html, /\/assets\/straclase-mark\.png/);
    }
    const favicon = read("public/assets/straclase-favicon.svg");
    assert.match(favicon, /M44 24l7-7 7 7-7 7z/);
    assert.equal(fs.statSync(path.join(root, "public/assets/straclase-mark.png")).size > 0, true);
    for (const asset of [
        "public/assets/straclase-icon-96.png",
        "public/assets/straclase-icon-192.png",
        "public/assets/straclase-icon-512.png",
        "public/assets/straclase-social.png"
    ]) {
        assert.equal(fs.statSync(path.join(root, asset)).size > 0, true);
    }
    const galleryScript = read("public/gallery.js");
    const transferScript = read("public/transfer.js");
    assert.match(galleryScript, /usesSystemBrand = !data\.logoUrl/);
    assert.match(galleryScript, /systemBrandLogo\.hidden = !usesSystemBrand/);
    assert.match(transferScript, /usesSystemBrand = !data\.logoUrl/);
    assert.match(transferScript, /transferSystemLogo"\)\.hidden = !usesSystemBrand/);
});

test("Mi marca ofrece una vista previa útil y protege el contraste público", () => {
    const dashboard = read("Frontend/index.html");
    const dashboardScript = read("Frontend/script.js");
    const dashboardCss = read("Frontend/style.css");
    const galleryScript = read("public/gallery.js");
    const galleryCss = read("public/gallery.css");
    const transferScript = read("public/transfer.js");

    assert.match(dashboard, /id="profileBrandLivePreview"/);
    assert.match(dashboard, /id="profileLiveLogo"/);
    assert.match(dashboard, /data-adjust-target="profileLogoScale"/);
    assert.match(dashboard, /data-position-group="profileLogoPositionX"/);
    assert.match(dashboard, /data-position-group="profileLogoPositionY"/);
    assert.doesNotMatch(dashboard, /id="profileLogo(?:Scale|PositionX|PositionY)" type="range"/);
    assert.match(dashboardScript, /function updateProfileBrandPreview\(\)/);
    assert.match(dashboardScript, /profileLiveLogo"\)\.addEventListener\("pointerdown"/);
    assert.match(dashboardScript, /function readableAccent\(/);
    assert.match(dashboardScript, /--preview-accent-readable/);
    assert.match(dashboardCss, /\.brand-editor-layout/);
    assert.match(dashboardCss, /--brand-preview-accent-text/);
    assert.match(galleryScript, /--accent-foreground/);
    assert.match(galleryScript, /--accent-readable/);
    assert.match(galleryScript, /--gallery-background/);
    assert.match(galleryScript, /mobileGalleryStyle/);
    assert.match(galleryScript, /mobileCoverZoom/);
    assert.match(galleryCss, /color: var\(--accent-foreground\)/);
    assert.match(galleryCss, /transform: scale\(var\(--cover-zoom\)\)/);
    assert.match(transferScript, /--accent-foreground/);
});

test("la analítica es consentida, privada y muestra únicamente datos reales", () => {
    const dashboard = read("Frontend/index.html");
    const dashboardScript = read("Frontend/script.js");
    const login = read("Frontend/login.html");
    const loginScript = read("Frontend/login.js");
    const home = read("public/home.html");
    const analytics = read("public/analytics.js");
    const privacy = read("public/privacy.html");
    assert.match(dashboard, /id="analyticsButton"[^>]+hidden/);
    assert.match(dashboard, /id="analyticsDialog"/);
    assert.match(dashboard, /analytics\.js\?v=/);
    assert.match(login, /analytics\.js\?v=/);
    assert.match(home, /analytics\.js\?v=/);
    assert.match(dashboardScript, /fetch\("\/analytics\/summary"\)/);
    assert.match(dashboardScript, /accountData\.analyticsAdmin !== true/);
    assert.match(dashboardScript, /straclaseAnalytics\?\.reset\(\)/);
    assert.match(loginScript, /capture\("signup_started"\)/);
    assert.match(loginScript, /capture\("signup_completed"\)/);
    assert.match(loginScript, /capture\("login_completed"\)/);
    assert.doesNotMatch(analytics, /Analítica respetuosa|analyticsPreferences/);
    assert.match(read("public/privacy.html"), /id="analyticsConsent"/);
    assert.match(analytics, /autocapture: false/);
    assert.match(analytics, /disable_session_recording: true/);
    assert.match(analytics, /opt_out_capturing_by_default: true/);
    assert.match(analytics, /consent\(\) !== "granted"/);
    assert.match(analytics, /transfer_completed/);
    assert.match(analytics, /PerformanceObserver/);
    assert.match(analytics, /largest-contentful-paint/);
    assert.doesNotMatch(read("public/gallery.html"), /analytics\.js/);
    assert.doesNotMatch(read("public/transfer.html"), /analytics\.js/);
    assert.match(privacy, /Cookies y analítica/);
    assert.match(privacy, /No se envían contraseñas, tokens, datos de pago, imágenes, archivos ni contenido privado/);
});

test("el SEO indexa la portada sin exponer entregas ni paneles privados", () => {
    const server = read("Backend/server.js");
    const home = read("public/home.html");
    const privatePages = [
        "Frontend/index.html",
        "Frontend/login.html",
        "public/gallery.html",
        "public/transfer.html"
    ];
    assert.match(server, /app\.get\("\/sitemap\.xml"/);
    assert.match(server, /Sitemap: \$\{publicBaseUrl\(req\)\}\/sitemap\.xml/);
    const robotsRoute = server.slice(
        server.indexOf('app.get("/robots.txt"'),
        server.indexOf('app.get("/sitemap.xml"')
    );
    assert.match(robotsRoute, /"Allow: \/"/);
    assert.doesNotMatch(robotsRoute, /"Disallow: \/"/);
    assert.match(robotsRoute, /Disallow: \/app/);
    assert.match(robotsRoute, /Disallow: \/gallery\//);
    assert.match(home, /rel="canonical" href="https:\/\/straclase\.com\/"/);
    assert.match(home, /property="og:title"/);
    assert.match(home, /property="og:image" content="https:\/\/straclase\.com\/assets\/straclase-social\.png"/);
    assert.match(home, /"@type": "Organization"/);
    assert.match(home, /"logo": "https:\/\/straclase\.com\/assets\/straclase-icon-512\.png"/);
    assert.match(home, /"@type": "WebSite"/);
    assert.match(home, /name="robots" content="index,follow,max-image-preview:large"/);
    for (const page of privatePages) {
        assert.match(read(page), /name="robots" content="noindex,nofollow/);
    }
});
