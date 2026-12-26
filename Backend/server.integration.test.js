const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("node:child_process");
const { Jimp } = require("jimp");
const Stripe = require("stripe");

const rootDirectory = path.join(__dirname, "..");

async function waitForServer(baseUrl, process) {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
        if (process.exitCode !== null) throw new Error("El servidor de prueba se detuvo");
        try {
            const response = await fetch(`${baseUrl}/healthz`);
            if (response.ok) return;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("El servidor de prueba no respondió");
}

async function jsonRequest(url, { method = "GET", body, cookie } = {}) {
    const response = await fetch(url, {
        method,
        headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(cookie ? { Cookie: cookie } : {})
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual"
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
}

test("recorrido de registro, permisos de visualización y envío", async () => {
    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "phocloud-release-"));
    const fixturePath = path.join(temporaryRoot, "fixture.png");
    await new Jimp({ width: 1200, height: 800, color: 0xc9aa70ff })
        .write(fixturePath);
    const png = fs.readFileSync(fixturePath);
    const port = 32_000 + (process.pid % 10_000);
    const baseUrl = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
        cwd: rootDirectory,
        env: {
            ...process.env,
            NODE_ENV: "test",
            PORT: String(port),
            PHOCLOUD_PUBLIC_URL: baseUrl,
            PHOCLOUD_DATABASE_PATH: path.join(temporaryRoot, "phocloud.db"),
            PHOCLOUD_UPLOADS_DIRECTORY: path.join(temporaryRoot, "uploads"),
            SMTP_HOST: "",
            SMTP_USER: "",
            SMTP_PASS: "",
            PHOCLOUD_FROM_EMAIL: "",
            STRACLASE_ENABLE_LEGACY_TRANSFERS: "true",
            PHOCLOUD_FREE_MONTHLY_ZIP_JOBS: "10",
            PHOCLOUD_FREE_MONTHLY_ZIP_GIB: "20"
        },
        stdio: "ignore"
    });

    try {
        await waitForServer(baseUrl, child);
        const { data: signupStatus } = await jsonRequest(`${baseUrl}/auth/status`);
        assert.equal(signupStatus.signupBilling, undefined);
        assert.equal(signupStatus.signupLimits, undefined);

        const robots = await fetch(`${baseUrl}/robots.txt`);
        const robotsText = await robots.text();
        assert.equal(robots.status, 200);
        assert.match(robotsText, /Allow: \/\n/);
        assert.doesNotMatch(robotsText, /Disallow: \/\n/);
        assert.match(robotsText, new RegExp(
            `Sitemap: ${baseUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\/sitemap\\.xml`
        ));
        const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
        const sitemapText = await sitemap.text();
        assert.equal(sitemap.status, 200);
        assert.match(sitemap.headers.get("content-type"), /application\/xml/);
        assert.match(sitemapText, new RegExp(
            `<loc>${baseUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\/<\\/loc>`
        ));

        const examplePage = await fetch(`${baseUrl}/galeria-ejemplo`);
        assert.equal(examplePage.status, 200);
        assert.match(examplePage.headers.get("x-robots-tag"), /noindex/);
        assert.match(await examplePage.text(), /id="lightbox"/);
        const { response: exampleResponse, data: example } = await jsonRequest(`${baseUrl}/gallery/ejemplo`);
        assert.equal(exampleResponse.status, 200);
        assert.equal(example.files.length, 4);
        assert.equal(example.coverFilename, example.files[0]);
        assert.ok(!example.favoritesEnabled && !example.allowOriginalDownload);
        const demoHome = await (await fetch(baseUrl)).text();
        for (const filename of example.files) {
            assert.ok(demoHome.includes(`/assets/${filename}`));
            const photo = await fetch(`${baseUrl}/assets/${filename}`, { method: "HEAD" });
            assert.equal(photo.status, 200);
            assert.match(photo.headers.get("content-type"), /image\/jpeg/);
        }

        const registration = {
            displayName: "Estudio Beta",
            email: "estudio@example.com",
            password: "ContrasenaTemporal123"
        };
        const rejected = await jsonRequest(`${baseUrl}/auth/register`, {
            method: "POST",
            body: { ...registration, acceptTerms: false }
        });
        assert.equal(rejected.response.status, 400);

        for (const invalidEmail of [
            "correo-invalido", "sin-arroba.example.com", "@example.com"
        ]) {
            const invalid = await jsonRequest(`${baseUrl}/auth/register`, {
                method: "POST",
                body: {
                    ...registration,
                    email: invalidEmail,
                    acceptTerms: true
                }
            });
            assert.equal(invalid.response.status, 400);
        }

        const registered = await jsonRequest(`${baseUrl}/auth/register`, {
            method: "POST",
            body: { ...registration, acceptTerms: true }
        });
        assert.equal(registered.response.status, 201);
        const firstVerificationToken = new URL(registered.data.devLink)
            .searchParams.get("token");
        const repeatedPassword = "ContrasenaRepetida123";
        const repeatedRegistration = await jsonRequest(`${baseUrl}/auth/register`, {
            method: "POST",
            body: {
                ...registration,
                password: repeatedPassword,
                acceptTerms: true
            }
        });
        assert.equal(repeatedRegistration.response.status, 201);
        const verificationToken = new URL(repeatedRegistration.data.devLink)
            .searchParams.get("token");
        assert.equal((await jsonRequest(`${baseUrl}/auth/verify-email`, {
            method: "POST",
            body: { token: firstVerificationToken }
        })).response.status, 400);
        const unverifiedLogin = await jsonRequest(`${baseUrl}/auth/login`, {
            method: "POST",
            body: {
                email: registration.email,
                password: repeatedPassword
            }
        });
        assert.equal(unverifiedLogin.response.status, 403);
        assert.equal(unverifiedLogin.data.verificationRequired, true);
        const verified = await jsonRequest(`${baseUrl}/auth/verify-email`, {
            method: "POST",
            body: { token: verificationToken }
        });
        assert.equal(verified.response.status, 200);
        assert.equal(verified.data.authenticated, true);
        assert.match(
            verified.response.headers.get("set-cookie") || "",
            /phocloud_session=/
        );

        const login = await jsonRequest(`${baseUrl}/auth/login`, {
            method: "POST",
            body: {
                email: registration.email.toUpperCase(),
                password: repeatedPassword
            }
        });
        assert.equal(login.response.status, 200);
        assert.equal(login.data.email, registration.email);
        let cookie = login.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0])
            .join("; ");
        const forgotten = await jsonRequest(`${baseUrl}/auth/forgot-password`, {
            method: "POST",
            body: { email: registration.email }
        });
        assert.equal(forgotten.response.status, 200);
        const resetToken = new URL(forgotten.data.devLink).searchParams.get("token");
        const newPassword = "NuevaContrasenaTemporal123";
        const reset = await jsonRequest(`${baseUrl}/auth/reset-password`, {
            method: "POST",
            body: { token: resetToken, password: newPassword }
        });
        assert.equal(reset.response.status, 200);
        assert.equal((await jsonRequest(`${baseUrl}/account`, { cookie })).response.status, 401);
        assert.equal((await jsonRequest(`${baseUrl}/auth/reset-password`, {
            method: "POST",
            body: { token: resetToken, password: newPassword }
        })).response.status, 400);
        assert.equal((await jsonRequest(`${baseUrl}/auth/login`, {
            method: "POST",
            body: {
                email: registration.email,
                password: repeatedPassword
            }
        })).response.status, 401);
        const loginAfterReset = await jsonRequest(`${baseUrl}/auth/login`, {
            method: "POST",
            body: { email: registration.email, password: newPassword }
        });
        assert.equal(loginAfterReset.response.status, 200);
        cookie = loginAfterReset.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0])
            .join("; ");
        const account = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(account.data.account.usage.galleryLimit, 3);
        assert.equal(account.data.account.usage.galleryLifetimeDays, 7);
        assert.equal(account.data.account.billing.enabled, false);
        const capabilities = await jsonRequest(
            `${baseUrl}/transfers/capabilities`, { cookie }
        );
        assert.equal(capabilities.response.status, 200);
        assert.equal(capabilities.data.uploadMode, "local");
        assert.equal(capabilities.data.maxTotalSize, 5 * 1024 * 1024 * 1024);
        assert.equal(capabilities.data.technicalMaxTotalSize, 50 * 1024 * 1024 * 1024);

        const transferForm = new FormData();
        transferForm.append("title", "Material para retocador");
        transferForm.append("message", "Incluye referencias y notas");
        transferForm.append("recipientEmail", "retocador@example.com");
        transferForm.append("password", "clave-transfer");
        transferForm.append("expiresAt", new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
        ).toISOString());
        transferForm.append("files", new File(
            [Buffer.from("contenido de prueba")], "instrucciones.txt",
            { type: "text/plain" }
        ));
        const transferUpload = await fetch(`${baseUrl}/transfers`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: transferForm
        });
        const transferUploadData = await transferUpload.json();
        assert.equal(transferUpload.status, 201);
        const transferApi = `${baseUrl}/transfer/${transferUploadData.transferId}`;
        assert.equal((await fetch(transferApi)).status, 401);
        const wrongTransferPassword = await jsonRequest(`${transferApi}/unlock`, {
            method: "POST", body: { password: "incorrecta" }
        });
        assert.equal(wrongTransferPassword.response.status, 401);
        const unlockedTransfer = await jsonRequest(`${transferApi}/unlock`, {
            method: "POST", body: { password: "clave-transfer" }
        });
        assert.equal(unlockedTransfer.response.status, 204);
        const transferCookie = unlockedTransfer.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0]).join("; ");
        const transferDetail = await jsonRequest(transferApi, { cookie: transferCookie });
        assert.equal(transferDetail.response.status, 200);
        assert.equal(transferDetail.data.files[0].name, "instrucciones.txt");
        const transferLifetime = Date.parse(transferDetail.data.expiresAt)
            - Date.parse(transferDetail.data.createdAt);
        assert.equal(transferLifetime, 24 * 60 * 60 * 1000);
        const accountWithTransfer = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(
            accountWithTransfer.data.account.usage.transferStorageLimitBytes,
            5 * 1024 * 1024 * 1024
        );
        const individualTransferDownload = await fetch(
            `${transferApi}/files/instrucciones.txt/download`,
            { headers: { Cookie: transferCookie } }
        );
        assert.equal(individualTransferDownload.status, 200);
        assert.equal(await individualTransferDownload.text(), "contenido de prueba");
        const transferZip = await fetch(`${transferApi}/download`, {
            headers: { Cookie: transferCookie }
        });
        assert.equal(transferZip.status, 200);
        assert.ok((await transferZip.arrayBuffer()).byteLength > 0);
        const transferList = await jsonRequest(`${baseUrl}/transfers`, { cookie });
        assert.equal(transferList.data.transfers[0].downloadCount, 2);
        const deletedTransfer = await jsonRequest(
            `${baseUrl}/transfers/${transferUploadData.transferId}`,
            { method: "DELETE", cookie }
        );
        assert.equal(deletedTransfer.response.status, 200);
        assert.equal((await fetch(transferApi)).status, 404);

        const guestCapabilities = await jsonRequest(
            `${baseUrl}/guest-transfer-capabilities`
        );
        assert.equal(guestCapabilities.response.status, 200);
        assert.equal(guestCapabilities.data.enabled, true);
        assert.equal(guestCapabilities.data.requiresAccount, false);
        assert.equal(guestCapabilities.data.uploadMode, "local");
        assert.equal(guestCapabilities.data.maxTotalSize, 3 * 1024 * 1024 * 1024);
        const guestPage = await fetch(`${baseUrl}/enviar`, { redirect: "manual" });
        assert.equal(guestPage.status, 301);
        assert.equal(guestPage.headers.get("location"), "/");
        const rootPage = await fetch(`${baseUrl}/`);
        assert.equal(rootPage.status, 200);
        assert.match(await rootPage.text(), /Galerías profesionales para fotógrafos/);

        const senderVerification = await jsonRequest(
            `${baseUrl}/transfer-sender-verification/request`,
            {
                method: "POST",
                body: { email: "remitente@example.com" }
            }
        );
        assert.equal(senderVerification.response.status, 200);
        assert.match(senderVerification.data.devCode, /^\d{6}$/);
        const guestCookie = senderVerification.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0]).join("; ");
        assert.match(guestCookie, /phocloud_guest_sender=/);
        const unverifiedForm = new FormData();
        unverifiedForm.append("title", "Envío sin verificar");
        unverifiedForm.append("recipientEmail", "destinatario@example.com");
        unverifiedForm.append("senderEmail", "remitente@example.com");
        unverifiedForm.append("files", new File(
            [Buffer.from("no debe guardarse")], "sin-verificar.txt",
            { type: "text/plain" }
        ));
        const unverifiedUpload = await fetch(`${baseUrl}/transfers`, {
            method: "POST",
            headers: { Cookie: guestCookie },
            body: unverifiedForm
        });
        assert.equal(unverifiedUpload.status, 403);
        assert.equal(
            (await unverifiedUpload.json()).code,
            "SENDER_EMAIL_VERIFICATION_REQUIRED"
        );
        const wrongSenderCode = await jsonRequest(
            `${baseUrl}/transfer-sender-verification/verify`,
            {
                method: "POST",
                cookie: guestCookie,
                body: {
                    email: "remitente@example.com",
                    code: "000000"
                }
            }
        );
        assert.equal(wrongSenderCode.response.status, 401);
        const verifiedSender = await jsonRequest(
            `${baseUrl}/transfer-sender-verification/verify`,
            {
                method: "POST",
                cookie: guestCookie,
                body: {
                    email: "remitente@example.com",
                    code: senderVerification.data.devCode
                }
            }
        );
        assert.equal(verifiedSender.response.status, 200);
        assert.equal(verifiedSender.data.verified, true);

        const guestForm = new FormData();
        guestForm.append("title", "Envío sin cuenta");
        guestForm.append("recipientEmail", "destinatario@example.com");
        guestForm.append("senderEmail", "remitente@example.com");
        guestForm.append("files", new File(
            [png], "invitado.png",
            { type: "image/png" }
        ));
        const guestUpload = await fetch(`${baseUrl}/transfers`, {
            method: "POST",
            headers: { Cookie: guestCookie },
            body: guestForm
        });
        const guestUploadData = await guestUpload.json();
        assert.equal(guestUpload.status, 201);
        assert.equal((await fetch(`${baseUrl}/t/${guestUploadData.transferId}`)).status, 200);
        const publicGuestTransfer = await jsonRequest(
            `${baseUrl}/transfer/${guestUploadData.transferId}`
        );
        assert.equal(publicGuestTransfer.response.status, 200);
        assert.equal("senderEmail" in publicGuestTransfer.data, false);
        const guestMail = await jsonRequest(
            `${baseUrl}/transfers/${guestUploadData.transferId}/send`,
            {
                method: "POST",
                cookie: guestCookie,
                body: { email: "destinatario@example.com" }
            }
        );
        assert.equal(guestMail.response.status, 200);
        assert.equal(guestMail.data.delivered, false);
        const redirectedGuestMail = await jsonRequest(
            `${baseUrl}/transfers/${guestUploadData.transferId}/send`,
            {
                method: "POST",
                cookie: guestCookie,
                body: { email: "otra-persona@example.com" }
            }
        );
        assert.equal(redirectedGuestMail.response.status, 403);
        const claimUrl =
            `${baseUrl}/transfers/${guestUploadData.transferId}/claim`;
        assert.equal((await jsonRequest(
            claimUrl, { method: "POST", cookie }
        )).response.status, 403);
        const claimed = await jsonRequest(claimUrl, {
            method: "POST",
            cookie: `${cookie}; ${guestCookie}`
        });
        assert.equal(claimed.response.status, 200);
        assert.equal(claimed.data.claimed, true);
        const claimedOptions = await jsonRequest(
            `${baseUrl}/transfers/${guestUploadData.transferId}/conversion-options`,
            { cookie }
        );
        assert.equal(claimedOptions.response.status, 200);
        assert.equal(claimedOptions.data.compatible[0].name, "invitado.png");
        assert.equal((await jsonRequest(
            `${baseUrl}/transfers/${guestUploadData.transferId}`,
            { method: "DELETE", cookie: guestCookie }
        )).response.status, 401);
        assert.equal((await jsonRequest(
            `${baseUrl}/transfers/${guestUploadData.transferId}`,
            { method: "DELETE", cookie }
        )).response.status, 200);

        const convertibleForm = new FormData();
        convertibleForm.append("title", "Boda para convertir");
        convertibleForm.append("files", new File(
            [png], "portada.png", { type: "image/png" }
        ));
        const convertibleUpload = await fetch(`${baseUrl}/transfers`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: convertibleForm
        });
        const convertible = await convertibleUpload.json();
        assert.equal(convertibleUpload.status, 201);
        const conversionOptionsUrl =
            `${baseUrl}/transfers/${convertible.transferId}/conversion-options`;
        assert.equal((await fetch(conversionOptionsUrl)).status, 401);
        const conversionOptions = await jsonRequest(conversionOptionsUrl, { cookie });
        assert.equal(conversionOptions.response.status, 200);
        assert.equal(conversionOptions.data.compatible.length, 1);
        assert.equal(conversionOptions.data.compatible[0].name, "portada.png");
        assert.equal(conversionOptions.data.excluded.length, 0);

        const conversionBody = {
            idempotencyKey: "integracion-conversion-001",
            selectedFileIds: [conversionOptions.data.compatible[0].sourceId],
            coverFileId: conversionOptions.data.compatible[0].sourceId,
            clientName: "Boda convertida",
            clientEmail: "cliente@example.com"
        };
        const startedConversion = await jsonRequest(
            `${baseUrl}/transfers/${convertible.transferId}/conversions`,
            { method: "POST", cookie, body: conversionBody }
        );
        assert.equal(startedConversion.response.status, 202);
        const replayedConversion = await jsonRequest(
            `${baseUrl}/transfers/${convertible.transferId}/conversions`,
            { method: "POST", cookie, body: conversionBody }
        );
        assert.ok([200, 202].includes(replayedConversion.response.status));
        assert.equal(
            replayedConversion.data.conversion.id,
            startedConversion.data.conversion.id
        );
        let conversion = startedConversion.data.conversion;
        for (let attempt = 0; attempt < 100 && conversion.status !== "ready";
            attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 50));
            const status = await jsonRequest(
                `${baseUrl}/transfers/${convertible.transferId}/conversions/${conversion.id}`,
                { cookie }
            );
            conversion = status.data.conversion;
        }
        assert.equal(conversion.status, "ready");
        const convertedGallery = await jsonRequest(
            `${baseUrl}/deliveries/${conversion.deliveryId}`, { cookie }
        );
        assert.equal(convertedGallery.response.status, 200);
        assert.deepEqual(convertedGallery.data.delivery.files, ["portada.png"]);
        assert.equal(convertedGallery.data.delivery.clientName, "Boda convertida");
        assert.equal((await jsonRequest(
            `${baseUrl}/transfer/${convertible.transferId}`, { cookie }
        )).response.status, 200);
        assert.equal((await jsonRequest(
            `${baseUrl}/deliveries/${conversion.deliveryId}`,
            { method: "DELETE", cookie }
        )).response.status, 200);
        assert.equal((await jsonRequest(
            `${baseUrl}/transfers/${convertible.transferId}`,
            { method: "DELETE", cookie }
        )).response.status, 200);

        const mixedForm = new FormData();
        mixedForm.append("title", "Fotos y documentos");
        mixedForm.append("files", new File(
            [png], "foto-mixta.png", { type: "image/png" }
        ));
        mixedForm.append("files", new File(
            [Buffer.from("raw")], "IMG_5438.cr2", { type: "image/x-canon-cr2" }
        ));
        const mixedUpload = await fetch(`${baseUrl}/transfers`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: mixedForm
        });
        const mixed = await mixedUpload.json();
        assert.equal(mixedUpload.status, 201);
        const mixedOptions = await jsonRequest(
            `${baseUrl}/transfers/${mixed.transferId}/conversion-options`,
            { cookie }
        );
        assert.equal(mixedOptions.response.status, 422);
        assert.equal(mixedOptions.data.code, "TRANSFER_NOT_PHOTO_ONLY");
        const listedTransfers = await jsonRequest(`${baseUrl}/transfers`, { cookie });
        assert.equal(
            listedTransfers.data.transfers.find(
                (transfer) => transfer.id === mixed.transferId
            ).galleryEligible,
            false
        );
        const rejectedMixedConversion = await jsonRequest(
            `${baseUrl}/transfers/${mixed.transferId}/conversions`,
            {
                method: "POST",
                cookie,
                body: {
                    idempotencyKey: "integracion-mixta-001",
                    selectedFileIds: ["foto-mixta.png"],
                    clientName: "No debe convertirse"
                }
            }
        );
        assert.equal(rejectedMixedConversion.response.status, 422);
        assert.equal((await jsonRequest(
            `${baseUrl}/transfers/${mixed.transferId}`,
            { method: "DELETE", cookie }
        )).response.status, 200);

        const guestGalleryCapabilities = await jsonRequest(
            `${baseUrl}/guest-gallery-capabilities`
        );
        assert.equal(guestGalleryCapabilities.response.status, 200);
        assert.equal(guestGalleryCapabilities.data.requiresAccount, false);
        assert.equal(guestGalleryCapabilities.data.maxFiles, 100);
        assert.equal(guestGalleryCapabilities.data.maxTotalSize, 1024 * 1024 * 1024);

        const guestGalleryForm = new FormData();
        guestGalleryForm.append("clientName", "Galería rápida");
        guestGalleryForm.append("photos", new File(
            [png], "invitada.png", { type: "image/png" }
        ));
        const guestGalleryUpload = await fetch(`${baseUrl}/upload`, {
            method: "POST",
            body: guestGalleryForm
        });
        const guestGalleryData = await guestGalleryUpload.json();
        assert.equal(guestGalleryUpload.status, 201);
        assert.equal(guestGalleryData.guest, true);
        assert.match(guestGalleryData.saveKey, /^[A-Za-z0-9_-]{43}$/);
        assert.ok(Date.parse(guestGalleryData.expiresAt) > Date.now());
        assert.ok(Date.parse(guestGalleryData.expiresAt)
            <= Date.now() + 24 * 60 * 60 * 1000 + 5000);
        assert.match(guestGalleryData.link, /\/s\/[0-9a-f-]+$/);
        const guestGalleryCookie = guestGalleryUpload.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0]).join("; ");
        assert.match(guestGalleryCookie, /phocloud_guest_sender=/);
        const galleryClaimUrl = `${baseUrl}/galleries/${guestGalleryData.galleryId}/claim`;
        const recoveryUrl = `${baseUrl}/galleries/guest/recover`;
        assert.equal((await jsonRequest(recoveryUrl, { method: "POST" })).response.status, 204);
        const recovered = await jsonRequest(recoveryUrl, {
            method: "POST", cookie: guestGalleryCookie
        });
        assert.equal(recovered.response.status, 200);
        assert.equal(recovered.data.saveKey, guestGalleryData.saveKey);
        assert.equal(recovered.data.link, guestGalleryData.link);
        const guestGalleryPublic = await jsonRequest(`${baseUrl}/gallery/${guestGalleryData.galleryId}`);
        assert.equal(guestGalleryPublic.response.status, 200);
        assert.ok(!JSON.stringify(guestGalleryPublic.data).includes(guestGalleryData.saveKey));
        const claimData = {
            claimGallery: guestGalleryData.galleryId,
            claimKey: guestGalleryData.saveKey
        };
        assert.equal((await jsonRequest(galleryClaimUrl, {
            method: "POST", body: { claimKey: "a".repeat(43) }, cookie
        })).response.status, 403);
        assert.equal((await jsonRequest(galleryClaimUrl, {
            method: "POST", body: claimData
        })).response.status, 401);
        const secondGuestGallery = new FormData();
        secondGuestGallery.append("clientName", "Otra galería");
        secondGuestGallery.append("photos", new File(
            [png], "otra.png", { type: "image/png" }
        ));
        const rejectedGuestGallery = await fetch(`${baseUrl}/upload`, {
            method: "POST",
            headers: { Cookie: guestGalleryCookie },
            body: secondGuestGallery
        });
        assert.equal(rejectedGuestGallery.status, 403);
        assert.equal((await rejectedGuestGallery.json()).code, "GUEST_GALLERY_LIMIT");
        const galleryRegistration = await jsonRequest(`${baseUrl}/auth/register`, {
            method: "POST",
            body: { ...registration, email: "galeria@example.com", acceptTerms: true, signupPlan: "professional", ...claimData }
        });
        assert.equal(galleryRegistration.response.status, 201);
        const verifyGalleryLink = new URL(galleryRegistration.data.devLink);
        const emailClaim = new URLSearchParams(verifyGalleryLink.hash.slice(1));
        assert.equal(emailClaim.get("claimGallery"), claimData.claimGallery);
        assert.equal(emailClaim.get("claimKey"), claimData.claimKey);
        assert.equal(verifyGalleryLink.searchParams.has("claimKey"), false);
        assert.equal(verifyGalleryLink.searchParams.has("signupPlan"), false);
        const galleryVerification = await jsonRequest(`${baseUrl}/auth/verify-email`, {
            method: "POST", body: { token: verifyGalleryLink.searchParams.get("token") }
        });
        assert.equal(galleryVerification.response.status, 200);
        const newBrowserCookie = galleryVerification.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0]).join("; ");
        const claimedGallery = await jsonRequest(galleryClaimUrl, {
            method: "POST", cookie: newBrowserCookie,
            body: { claimKey: emailClaim.get("claimKey") }
        });
        assert.equal(claimedGallery.response.status, 200);
        assert.equal(claimedGallery.data.claimed, true);
        assert.equal((await jsonRequest(
            `${baseUrl}/deliveries/${guestGalleryData.galleryId}`, { cookie: newBrowserCookie }
        )).response.status, 200);
        assert.equal((await jsonRequest(galleryClaimUrl, {
            method: "POST", body: claimData, cookie
        })).response.status, 403);
        assert.equal((await jsonRequest(recoveryUrl, {
            method: "POST", cookie: guestGalleryCookie
        })).response.status, 204);
        assert.equal((await jsonRequest(
            `${baseUrl}/deliveries/${guestGalleryData.galleryId}`,
            { method: "DELETE", cookie: newBrowserCookie }
        )).response.status, 200);

        const form = new FormData();
        form.append("clientName", "Cliente Beta");
        form.append("clientEmail", "cliente@example.com");
        form.append("viewingEnabled", "false");
        form.append("socialLinks", JSON.stringify([
            { label: "Mi web", url: "estudio-ejemplo.com" },
            { label: "Reservas", url: "booking.example.com/fotografo" }
        ]));
        form.append("photos", new File([png], "foto.png", { type: "image/png" }));
        const upload = await fetch(`${baseUrl}/upload`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: form
        });
        const uploadData = await upload.json();
        assert.equal(upload.status, 201);

        const galleryUrl = `${baseUrl}/gallery/${uploadData.galleryId}`;
        assert.equal((await fetch(galleryUrl)).status, 404);
        const ownerGalleryResponse = await fetch(galleryUrl, {
            headers: { Cookie: cookie }
        });
        assert.equal(ownerGalleryResponse.status, 200);
        const ownerGallery = await ownerGalleryResponse.json();
        assert.deepEqual(ownerGallery.socialLinks, [
            { label: "Mi web", url: "https://estudio-ejemplo.com/" },
            { label: "Reservas", url: "https://booking.example.com/fotografo" }
        ]);

        const hiddenSend = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}/send`,
            { method: "POST", body: {}, cookie }
        );
        assert.equal(hiddenSend.response.status, 409);

        const detail = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}`,
            { cookie }
        );
        assert.equal(detail.data.policy.galleryLifetimeDays, 7);
        const defaultLifetime = Date.parse(detail.data.delivery.expiresAt) - Date.now();
        assert.ok(defaultLifetime > 6 * 24 * 60 * 60 * 1000);
        assert.ok(defaultLifetime < 8 * 24 * 60 * 60 * 1000);
        const overlongExpiry = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}`,
            {
                method: "PUT",
                cookie,
                body: {
                    ...detail.data.delivery,
                    expiresAt: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString()
                }
            }
        );
        assert.equal(overlongExpiry.response.status, 400);
        assert.match(overlongExpiry.data.error, /hasta 7 días/);
        const visible = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}`,
            {
                method: "PUT",
                cookie,
                body: {
                    ...detail.data.delivery,
                    viewingEnabled: true,
                    password: "",
                    removePassword: false,
                    backgroundMode: "gradient",
                    backgroundColor: "#f8f1e4",
                    backgroundColor2: "#27364a",
                    gradientAngle: 120,
                    textColor: "#ffffff",
                    buttonColor: "#b97a36",
                    galleryStyle: "editorial",
                    mobileGalleryStyle: "grid",
                    coverStyle: "frame",
                    mobileCoverStyle: "immersive",
                    coverPositionX: 34,
                    coverPositionY: 62,
                    coverZoom: 145,
                    mobileCoverPositionX: 71,
                    mobileCoverPositionY: 28,
                    mobileCoverZoom: 180
                }
            }
        );
        assert.equal(visible.response.status, 200);
        assert.equal((await fetch(galleryUrl)).status, 200);
        const publicGallery = await (await fetch(galleryUrl)).json();
        assert.equal(publicGallery.allowOriginalDownload, true);
        assert.equal(publicGallery.allowWebDownload, true);
        assert.equal(publicGallery.backgroundMode, "gradient");
        assert.equal(publicGallery.backgroundColor2, "#27364a");
        assert.equal(publicGallery.gradientAngle, 120);
        assert.equal(publicGallery.textColor, "#ffffff");
        assert.equal(publicGallery.buttonColor, "#b97a36");
        assert.equal(publicGallery.galleryStyle, "editorial");
        assert.equal(publicGallery.mobileGalleryStyle, "grid");
        assert.equal(publicGallery.coverStyle, "frame");
        assert.equal(publicGallery.mobileCoverStyle, "immersive");
        assert.equal(publicGallery.coverZoom, 145);
        assert.equal(publicGallery.mobileCoverZoom, 180);

        const template = await jsonRequest(`${baseUrl}/templates`, {
            method: "POST",
            cookie,
            body: {
                name: "Bodas elegante",
                settings: { galleryStyle: "editorial", selectionLimit: 1 }
            }
        });
        assert.equal(template.response.status, 201);
        assert.equal((await jsonRequest(`${baseUrl}/templates`, { cookie }))
            .data.templates.length, 1);

        const section = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}/sections`,
            { method: "POST", cookie, body: { name: "Ceremonia" } }
        );
        assert.equal(section.response.status, 201);
        const filename = publicGallery.files[0];
        const assigned = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}/photos/${encodeURIComponent(filename)}/section`,
            { method: "PUT", cookie, body: { sectionId: section.data.section.id } }
        );
        assert.equal(assigned.response.status, 200);

        const selected = await jsonRequest(`${galleryUrl}/favorites`, {
            method: "POST",
            body: { filename }
        });
        assert.equal(selected.response.status, 201);
        const commented = await jsonRequest(
            `${galleryUrl}/favorites/${encodeURIComponent(filename)}/comment`,
            { method: "PUT", body: { comment: "Quiero esta en blanco y negro" } }
        );
        assert.equal(commented.response.status, 200);
        const submitted = await jsonRequest(`${galleryUrl}/selection/submit`, {
            method: "POST",
            body: { clientName: "Cliente Beta", clientEmail: "cliente@example.com" }
        });
        assert.equal(submitted.response.status, 200);
        const lockedFavorite = await jsonRequest(
            `${galleryUrl}/favorites/${encodeURIComponent(filename)}`,
            { method: "DELETE" }
        );
        assert.equal(lockedFavorite.response.status, 409);
        const selectionDetail = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}`,
            { cookie }
        );
        assert.equal(selectionDetail.data.delivery.selection.status, "submitted");
        assert.equal(selectionDetail.data.delivery.selectionComments[0].comment,
            "Quiero esta en blanco y negro");
        assert.ok(selectionDetail.data.delivery.activity.length >= 3);
        assert.equal(selectionDetail.data.delivery.sections[0].name, "Ceremonia");
        assert.equal(selectionDetail.data.delivery.mediaSections[filename], section.data.section.id);
        const reopened = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}/selection/reopen`,
            { method: "POST", cookie }
        );
        assert.equal(reopened.data.selection.status, "open");

        const originalZip = await fetch(`${galleryUrl}/download`);
        assert.equal(originalZip.status, 200);
        assert.ok((await originalZip.arrayBuffer()).byteLength > 0);
        const webZip = await fetch(`${galleryUrl}/download/web`);
        assert.equal(webZip.status, 200);
        assert.ok((await webZip.arrayBuffer()).byteLength > 0);
        const webPhoto = await fetch(
            `${galleryUrl}/photos/${encodeURIComponent(publicGallery.files[0])}/download/web`
        );
        assert.equal(webPhoto.status, 200);
        assert.ok((await webPhoto.arrayBuffer()).byteLength > 0);

        const sent = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}/send`,
            { method: "POST", body: {}, cookie }
        );
        assert.equal(sent.response.status, 200);
        assert.equal(sent.data.delivered, false);

        const uploadSimpleGallery = async (name, viewingEnabled) => {
            const galleryForm = new FormData();
            galleryForm.append("clientName", name);
            galleryForm.append("viewingEnabled", String(viewingEnabled));
            galleryForm.append("photos", new File(
                [png], `${name}.png`, { type: "image/png" }
            ));
            const response = await fetch(`${baseUrl}/upload`, {
                method: "POST",
                headers: { Cookie: cookie },
                body: galleryForm
            });
            return { response, data: await response.json() };
        };

        assert.equal((await uploadSimpleGallery("Activa dos", true)).response.status, 201);
        assert.equal((await uploadSimpleGallery("Activa tres", true)).response.status, 201);
        const fourthActive = await uploadSimpleGallery("Activa cuatro", true);
        assert.equal(fourthActive.response.status, 403);
        assert.equal(fourthActive.data.code, "PLAN_GALLERY_LIMIT");
        const fourthHidden = await uploadSimpleGallery("Entrega oculta", false);
        assert.equal(fourthHidden.response.status, 403);
        assert.equal(fourthHidden.data.code, "PLAN_GALLERY_LIMIT");
        const deletedForReplacement = await jsonRequest(
            `${baseUrl}/deliveries/${uploadData.galleryId}`,
            { method: "DELETE", cookie }
        );
        assert.equal(deletedForReplacement.response.status, 200);
        assert.equal(
            (await uploadSimpleGallery("Galería de reemplazo", true)).response.status,
            201
        );
        const finalAccount = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(finalAccount.data.account.usage.galleryCount, 3);
        assert.equal(finalAccount.data.account.usage.totalGalleryCount, 3);
        assert.equal((await fetch(`${baseUrl}/readyz`)).status, 200);
    } finally {
        child.kill("SIGTERM");
        await new Promise((resolve) => child.once("exit", resolve));
        fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
});

test("Stripe actualiza las cuotas mediante webhooks firmados e idempotentes", async () => {
    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "phocloud-billing-"));
    const port = 37_000 + (process.pid % 2_000);
    const baseUrl = `http://127.0.0.1:${port}`;
    const webhookSecret = "whsec_integration_test";
    const stripe = new Stripe("rk_test_integration");
    const child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
        cwd: rootDirectory,
        env: {
            ...process.env,
            NODE_ENV: "test",
            PORT: String(port),
            PHOCLOUD_PUBLIC_URL: baseUrl,
            PHOCLOUD_DATABASE_PATH: path.join(temporaryRoot, "phocloud.db"),
            PHOCLOUD_UPLOADS_DIRECTORY: path.join(temporaryRoot, "uploads"),
            PHOCLOUD_TRANSFERS_DIRECTORY: path.join(temporaryRoot, "transfers"),
            SMTP_HOST: "",
            SMTP_USER: "",
            SMTP_PASS: "",
            PHOCLOUD_FROM_EMAIL: "",
            PHOCLOUD_BILLING_ENABLED: "true",
            STRIPE_RESTRICTED_KEY: "rk_test_integration",
            STRIPE_WEBHOOK_SECRET: webhookSecret,
            STRIPE_CREATOR_PRICE_ID: "price_creator",
            STRIPE_PRO_PRICE_ID: "price_pro"
        },
        stdio: "ignore"
    });
    try {
        await waitForServer(baseUrl, child);
        const registration = {
            displayName: "Estudio Stripe",
            email: "stripe@example.com",
            password: "ContrasenaTemporal123",
            acceptTerms: true
        };
        const registered = await jsonRequest(`${baseUrl}/auth/register`, {
            method: "POST", body: registration
        });
        const verificationToken = new URL(registered.data.devLink)
            .searchParams.get("token");
        await jsonRequest(`${baseUrl}/auth/verify-email`, {
            method: "POST", body: { token: verificationToken }
        });
        const login = await jsonRequest(`${baseUrl}/auth/login`, {
            method: "POST",
            body: {
                email: registration.email,
                password: registration.password
            }
        });
        const cookie = login.response.headers.getSetCookie()
            .map((value) => value.split(";", 1)[0]).join("; ");

        async function sendEvent(event) {
            const payload = JSON.stringify(event);
            const signature = stripe.webhooks.generateTestHeaderString({
                payload, secret: webhookSecret
            });
            return fetch(`${baseUrl}/billing/webhook`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Stripe-Signature": signature
                },
                body: payload
            });
        }

        const checkoutEvent = {
            id: "evt_checkout_complete",
            type: "checkout.session.completed",
            data: { object: {
                id: "cs_test",
                client_reference_id: "1",
                customer: "cus_test",
                subscription: "sub_test",
                payment_status: "paid",
                metadata: {
                    phocloud_user_id: "1",
                    phocloud_plan: "professional"
                }
            } }
        };
        assert.equal((await sendEvent(checkoutEvent)).status, 200);
        assert.equal((await sendEvent(checkoutEvent)).status, 200);
        let account = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(account.data.account.billing.enabled, true);
        assert.equal(account.data.account.plan, "professional");
        assert.equal(account.data.account.usage.galleryLimit, 25);

        const periodEnd = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
        assert.equal((await sendEvent({
            id: "evt_subscription_updated",
            type: "customer.subscription.updated",
            data: { object: {
                id: "sub_test",
                customer: "cus_test",
                status: "active",
                current_period_end: periodEnd,
                metadata: { phocloud_user_id: "1", phocloud_plan: "studio" },
                items: { data: [{ price: { id: "price_pro" } }] }
            } }
        })).status, 200);
        account = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(account.data.account.plan, "studio");
        assert.equal(account.data.account.usage.galleryLimit, 100);

        assert.equal((await sendEvent({
            id: "evt_invoice_failed",
            type: "invoice.payment_failed",
            data: { object: {
                id: "in_test",
                customer: "cus_test",
                subscription: "sub_test"
            } }
        })).status, 200);
        account = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(account.data.account.planStatus, "past_due");
        assert.equal(account.data.account.usage.galleryLimit, 100);

        assert.equal((await sendEvent({
            id: "evt_subscription_deleted",
            type: "customer.subscription.deleted",
            data: { object: {
                id: "sub_test",
                customer: "cus_test",
                status: "canceled",
                metadata: { phocloud_user_id: "1", phocloud_plan: "studio" },
                items: { data: [{ price: { id: "price_pro" } }] }
            } }
        })).status, 200);
        account = await jsonRequest(`${baseUrl}/account`, { cookie });
        assert.equal(account.data.account.plan, "free");
        assert.equal(account.data.account.usage.galleryLimit, 3);
    } finally {
        child.kill("SIGTERM");
        await new Promise((resolve) => child.once("exit", resolve));
        fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
});

test("producción no expone la configuración privilegiada inicial", async () => {
    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "phocloud-production-"));
    const port = 42_000 + (process.pid % 5_000);
    const baseUrl = `http://127.0.0.1:${port}`;
    const publicUrl = "https://app.valid-domain.es";
    const child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
        cwd: rootDirectory,
        env: {
            ...process.env,
            NODE_ENV: "production",
            PORT: String(port),
            PHOCLOUD_PUBLIC_URL: publicUrl,
            PHOCLOUD_DATABASE_PATH: path.join(temporaryRoot, "data", "phocloud.db"),
            PHOCLOUD_UPLOADS_DIRECTORY: path.join(temporaryRoot, "uploads"),
            PHOCLOUD_TRANSFERS_DIRECTORY: path.join(temporaryRoot, "transfers"),
            SMTP_HOST: "smtp.example.test",
            SMTP_USER: "user",
            SMTP_PASS: "secret",
            PHOCLOUD_FROM_EMAIL: "Straclase <noreply@valid-domain.es>",
            PHOCLOUD_LEGAL_NAME: "Galería Digital SL",
            PHOCLOUD_LEGAL_EMAIL: "legal@valid-domain.es",
            PHOCLOUD_LEGAL_COUNTRY: "España",
            PHOCLOUD_LEGAL_ADDRESS: "Calle Mayor 1, Madrid",
            PHOCLOUD_LEGAL_TAX_ID: "B12345678",
            PHOCLOUD_TRANSFER_STORAGE: "local"
        },
        stdio: "ignore"
    });
    try {
        await waitForServer(baseUrl, child);
        const status = await jsonRequest(`${baseUrl}/auth/status`);
        assert.equal(status.data.setupRequired, false);
        assert.equal(status.data.googleAuthEnabled, false);
        const analyticsConfig = await jsonRequest(`${baseUrl}/analytics/config`);
        assert.equal(analyticsConfig.response.status, 200);
        assert.equal(analyticsConfig.data.enabled, false);
        assert.equal(analyticsConfig.data.region, "EU");
        const analyticsSummary = await fetch(`${baseUrl}/analytics/summary`);
        assert.equal(analyticsSummary.status, 401);
        const googleUnavailable = await fetch(`${baseUrl}/auth/google`, {
            redirect: "manual"
        });
        assert.equal(googleUnavailable.status, 302);
        assert.match(
            googleUnavailable.headers.get("location"),
            /^\/login\?oauthError=/
        );
        const setup = await fetch(`${baseUrl}/auth/setup`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: publicUrl
            },
            body: JSON.stringify({
                email: "intruso@example.com",
                password: "ContrasenaTemporal123"
            })
        });
        assert.equal(setup.status, 404);
    } finally {
        child.kill("SIGTERM");
        await new Promise((resolve) => child.once("exit", resolve));
        fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
});
