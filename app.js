(function () {
  "use strict";

  const CFG = window.HILFERNOVA_CONFIG || {};
  const PORTAL_URL = CFG.PORTAL_URL || "";
  const API_URL = (CFG.API_URL || "").trim();

  const HAS_GAS =
    typeof window.google !== "undefined" &&
    window.google.script &&
    window.google.script.run;

  const LIVE_MODE = Boolean(HAS_GAS || API_URL);

  let TOKEN = "";
  let ROLE = "";
  let DASH = null;
  let PREVIEW = false;

  function $(id) {
    return document.getElementById(id);
  }

  function v(id) {
    const el = $(id);
    return el ? el.value : "";
  }

  function esc(value) {
    return String(value || "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function safeUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    try {
      const u = new URL(s, window.location.href);
      if (u.protocol === "https:" || u.protocol === "http:") {
        return u.href;
      }
      return "";
    } catch (_) {
      return "";
    }
  }

  function safeId(value) {
    return btoa(unescape(encodeURIComponent(String(value || "")))).replace(/[^a-zA-Z0-9]/g, "");
  }

  function msg(text) {
    const el = $("message");
    if (el) el.textContent = text || "";
  }

  function setPortalLinks() {
    if (!PORTAL_URL) return;
    ["headerPortalLink", "heroPortalBtn", "cardPortalBtn", "footerPortalLink"].forEach((id) => {
      const link = $(id);
      if (link) link.href = PORTAL_URL;
    });
  }

  /**
   * Adaptador de backend:
   * - Dentro de Google Apps Script usa `google.script.run`.
   * - En GitHub Pages con `CONFIG.API_URL` configurado usa POST `text/plain`
   *   para evitar preflight CORS con Google Apps Script Web Apps.
   */
  function call(name, ...args) {
    if (HAS_GAS) {
      return new Promise((resolve, reject) => {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler((err) => reject(new Error(err && err.message ? err.message : String(err))))
          [name](...args);
      });
    }

    if (API_URL) {
      return fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: name, args })
      })
        .then(async (res) => {
          const text = await res.text();
          let payload;
          try {
            payload = JSON.parse(text);
          } catch (_) {
            throw new Error("El servidor no devolvió una respuesta JSON válida.");
          }
          if (!res.ok || payload.ok === false) {
            throw new Error(payload.error || "No se pudo completar la solicitud.");
          }
          return payload.data;
        });
    }

    return Promise.reject(new Error("El inicio de sesión directo requiere configurar API_URL o abrir el portal oficial."));
  }

  function activateLiveModeUI() {
    const portalBox = $("portalModeBox");
    const liveBox = $("liveAuthBox");
    if (LIVE_MODE) {
      if (portalBox) portalBox.classList.add("hidden");
      if (liveBox) liveBox.classList.remove("hidden");
    } else {
      if (portalBox) portalBox.classList.remove("hidden");
      if (liveBox) liveBox.classList.add("hidden");
    }
  }

  async function sendCode() {
    const btn = $("sendBtn");
    try {
      btn.disabled = true;
      msg("Enviando código...");
      await call("sendLoginCode", v("email"));
      $("codeArea").classList.remove("hidden");
      $("verifyBtn").classList.remove("hidden");
      btn.textContent = "Reenviar código";
      msg("Revisa tu correo. El código vence en 10 minutos.");
    } catch (e) {
      msg(e.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function verifyCode() {
    const btn = $("verifyBtn");
    try {
      btn.disabled = true;
      msg("Verificando...");
      const r = await call("verifyLoginCode", v("email"), v("code"));
      TOKEN = r.token;
      ROLE = r.profile.role;
      $("portalView").classList.add("hidden");
      $("app").classList.remove("hidden");
      await loadDashboard();
    } catch (e) {
      msg(e.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function loadDashboard() {
    try {
      DASH = await call("getDashboard", TOKEN);
      PREVIEW = false;
      render();
    } catch (e) {
      alert(e.message);
      await logout();
    }
  }

  function render() {
    $("hello").textContent =
      ROLE === "admin"
        ? "Panel de Líder Hilfer"
        : "Hola, " + (DASH.profile && DASH.profile.fullName ? DASH.profile.fullName : "manager");

    $("profileLine").textContent =
      ROLE === "admin"
        ? "Administración de Academia Hilfernova"
        : (DASH.profile && DASH.profile.email ? DASH.profile.email : "") +
          " · ID Timo: " +
          (DASH.profile && DASH.profile.timoId ? DASH.profile.timoId : "");

    const isAdminView = ROLE === "admin" && !PREVIEW;
    $("adminPanel").classList.toggle("hidden", !isAdminView);
    $("studentPreview").classList.toggle("hidden", ROLE !== "admin");
    $("studentPreview").textContent = PREVIEW ? "Volver al panel admin" : "Vista de alumna";
    $("studentPanel").classList.toggle("hidden", isAdminView);

    if (isAdminView) {
      const c = DASH.counts || { students: 0, active: 0, modules: 0, certificates: 0 };
      $("stats").innerHTML = [
        ["Alumnas", c.students],
        ["Activas", c.active],
        ["Módulos publicados", c.modules],
        ["Certificados", c.certificates]
      ]
        .map(
          (item) =>
            '<div class="module"><h2>' +
            esc(item[1]) +
            '</h2><span class="muted">' +
            esc(item[0]) +
            "</span></div>"
        )
        .join("");
      loadStudents();
    }

    renderModules();
    renderCertificates();
    fillModuleSelect();
  }

  function togglePreview() {
    if (!PREVIEW) {
      PREVIEW = true;
      $("hello").textContent = "Vista de alumna (previsualización)";
      $("profileLine").textContent = "Esta vista no modifica progreso ni permite rendir evaluaciones.";
      $("adminPanel").classList.add("hidden");
      $("studentPanel").classList.remove("hidden");
      $("studentPreview").textContent = "Volver al panel admin";
      renderModules();
      renderCertificates();
    } else {
      PREVIEW = false;
      render();
    }
  }

  function renderModules() {
    const el = $("modules");
    const list = DASH && Array.isArray(DASH.modules) ? DASH.modules : [];
    el.innerHTML =
      list
        .map((m) => {
          const id = esc(m.id);
          return (
            '<div class="module">' +
            '<span class="pill pill-light">Módulo ' +
            esc(m.number) +
            "</span>" +
            '<h3 style="margin-top:10px">' +
            esc(m.title) +
            "</h3>" +
            "<p>" +
            esc(m.description || "") +
            "</p>" +
            '<div class="row">' +
            '<button class="secondary" type="button" data-action="open-module" data-id="' +
            id +
            '">Ver clases</button>' +
            (ROLE === "student" && !PREVIEW
              ? '<button type="button" data-action="open-quiz" data-id="' +
                id +
                '">Rendir evaluación</button>'
              : "") +
            "</div></div>"
          );
        })
        .join("") || '<p class="muted">Próximamente se publicarán las clases.</p>';
  }

  async function openModule(id) {
    try {
      const r = await call("getModuleContent", TOKEN, id);
      const viewer = $("moduleViewer");
      viewer.classList.remove("hidden");

      const lessonsHtml = (r.lessons || [])
        .map((l) => {
          const videoHref = safeUrl(l.videoUrl);
          const linksHtml = String(l.resourceLinks || "")
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const parts = line.split("|");
              const label = parts.length > 1 ? parts[0].trim() : "Abrir / descargar recurso";
              const href = safeUrl(parts.length > 1 ? parts.slice(1).join("|") : parts[0]);
              if (!href) return "";
              return (
                '<a class="btn btn-secondary" href="' +
                esc(href) +
                '" target="_blank" rel="noopener noreferrer">' +
                esc(label) +
                "</a>"
              );
            })
            .filter(Boolean)
            .join("");

          return (
            '<article class="lesson-view-item">' +
            "<h3>" +
            esc(l.title) +
            "</h3>" +
            '<p class="lesson-body">' +
            esc(l.body) +
            "</p>" +
            '<div class="resource-links">' +
            (videoHref
              ? '<a class="btn" href="' +
                esc(videoHref) +
                '" target="_blank" rel="noopener noreferrer">Ver video</a>'
              : "") +
            linksHtml +
            "</div></article>"
          );
        })
        .join("");

      viewer.innerHTML =
        '<div class="module">' +
        '<div class="row" style="justify-content:space-between;">' +
        "<h2>" +
        esc(r.module.title) +
        "</h2>" +
        '<button type="button" class="secondary" data-action="close-viewer">Cerrar</button>' +
        "</div>" +
        (lessonsHtml || '<p class="muted">Este módulo todavía no tiene lecciones publicadas.</p>') +
        "</div>";

      viewer.scrollIntoView({ behavior: "smooth", block: "start" });

      if (ROLE === "student" && !PREVIEW) {
        (r.lessons || []).forEach((l) => {
          call("markLessonViewed", TOKEN, id, l.id).catch(() => {});
        });
      }
    } catch (e) {
      alert(e.message);
    }
  }

  async function openQuiz(id) {
    try {
      const qs = await call("getQuizQuestions", TOKEN, id);
      if (!qs || !qs.length) {
        alert("Esta evaluación todavía no está configurada.");
        return;
      }
      const area = $("quizArea");
      area.classList.remove("hidden");
      area.innerHTML =
        "<h2>Evaluación del módulo</h2>" +
        qs
          .map(
            (q, i) =>
              '<div class="module" style="margin:12px 0">' +
              "<b>" +
              (i + 1) +
              ". " +
              esc(q.prompt) +
              "</b>" +
              (q.options || [])
                .map(
                  (o, j) =>
                    '<label style="font-weight:normal;display:flex;align-items:center;gap:8px">' +
                    '<input type="radio" name="q_' +
                    i +
                    '" value="' +
                    j +
                    '">' +
                    "<span>" +
                    esc(o) +
                    "</span></label>"
                )
                .join("") +
              "</div>"
          )
          .join("") +
        '<div class="row" style="margin-top:12px">' +
        '<button type="button" data-action="send-quiz" data-id="' +
        esc(id) +
        '" data-total="' +
        qs.length +
        '">Enviar evaluación</button>' +
        '<button type="button" class="secondary" data-action="close-quiz">Cerrar</button>' +
        "</div>";
      area.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      alert(e.message);
    }
  }

  async function sendQuiz(id, total) {
    try {
      const answers = [];
      for (let i = 0; i < total; i++) {
        const selected = document.querySelector('input[name="q_' + i + '"]:checked');
        if (!selected) {
          alert("Responde todas las preguntas.");
          return;
        }
        answers.push(Number(selected.value));
      }
      const r = await call("submitQuiz", TOKEN, id, answers);
      alert(
        "Tu resultado: " +
          r.score +
          "%. " +
          (r.passed
            ? "¡Módulo aprobado!"
            : "Aún no alcanzas la nota mínima de " + r.passPercent + "%. Puedes volver a intentarlo.")
      );
      $("quizArea").classList.add("hidden");
      await loadDashboard();
    } catch (e) {
      alert(e.message);
    }
  }

  async function saveProfile() {
    try {
      await call("updateOwnProfile", TOKEN, {
        whatsapp: v("profileWhatsapp"),
        photoUrl: v("profilePhoto")
      });
      alert("Perfil actualizado.");
    } catch (e) {
      alert(e.message);
    }
  }

  async function addQuestion() {
    try {
      const opts = v("questionOptions")
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      const correct = Number(v("questionCorrect")) - 1;
      await call("saveQuestion", TOKEN, {
        moduleId: v("questionModule"),
        prompt: v("questionPrompt"),
        options: opts,
        correctIndex: correct,
        explanation: v("questionExplanation")
      });
      ["questionPrompt", "questionOptions", "questionExplanation"].forEach((id) => {
        $(id).value = "";
      });
      alert("Pregunta guardada.");
    } catch (e) {
      alert(e.message);
    }
  }

  function renderCertificates() {
    const list = DASH && Array.isArray(DASH.certificates) ? DASH.certificates : [];
    $("certificates").innerHTML = list.length
      ? list
          .map((c) => {
            const href = safeUrl(c.fileUrl);
            return (
              '<div class="module" style="margin-top:10px">' +
              "<b>" +
              esc(c.certificateType === "final" ? "Certificado integral" : "Certificado de módulo") +
              "</b>" +
              "<p>Código: " +
              esc(c.verificationCode) +
              "</p>" +
              (href
                ? '<a class="btn btn-secondary" href="' +
                  esc(href) +
                  '" target="_blank" rel="noopener noreferrer">Abrir / descargar certificado PDF</a>'
                : "") +
              "</div>"
            );
          })
          .join("")
      : "Todavía no tienes certificados emitidos.";
  }

  async function loadStudents() {
    try {
      const list = await call("adminListStudents", TOKEN);
      $("studentsList").innerHTML =
        (list || [])
          .map((s) => {
            const sid = safeId(s.email);
            const statuses = ["Activa", "Inactiva", "Bloqueada", "Dada de baja"];
            const options = statuses
              .map(
                (st) =>
                  "<option" +
                  (st === s.status ? " selected" : "") +
                  ">" +
                  esc(st) +
                  "</option>"
              )
              .join("");
            return (
              '<div class="module" style="margin:10px 0">' +
              "<b>" +
              esc(s.fullName) +
              "</b> · " +
              esc(s.email) +
              "<p>ID Timo: " +
              esc(s.timoId) +
              " · WhatsApp: " +
              esc(s.whatsapp) +
              " · Estado: " +
              esc(s.status) +
              "</p>" +
              '<div class="row">' +
              '<select id="st_' +
              sid +
              '" style="max-width:220px">' +
              options +
              "</select>" +
              '<button class="secondary" type="button" data-action="status-student" data-email="' +
              esc(s.email) +
              '">Actualizar estado</button>' +
              "</div></div>"
            );
          })
          .join("") || '<p class="muted">Todavía no hay alumnas registradas.</p>';
    } catch (e) {
      alert(e.message);
    }
  }

  async function statusStudent(email) {
    try {
      const status = $("st_" + safeId(email)).value;
      await call("setStudentStatus", TOKEN, email, status);
      await loadStudents();
      alert("Estado actualizado.");
    } catch (e) {
      alert(e.message);
    }
  }

  async function addStudent() {
    try {
      await call("registerStudent", TOKEN, {
        fullName: v("newName"),
        email: v("newEmail"),
        timoId: v("newTimo"),
        whatsapp: v("newWhatsapp")
      });
      ["newName", "newEmail", "newTimo", "newWhatsapp"].forEach((id) => {
        $(id).value = "";
      });
      await loadStudents();
      alert("Alumna creada. Ya puede solicitar su código de acceso.");
    } catch (e) {
      alert(e.message);
    }
  }

  async function addModule() {
    try {
      await call("saveModule", TOKEN, {
        number: v("modNumber"),
        title: v("modTitle"),
        description: v("modDesc"),
        passPercent: v("modPass"),
        published: $("modPublished").checked
      });
      DASH = await call("getDashboard", TOKEN);
      render();
      alert("Módulo guardado.");
    } catch (e) {
      alert(e.message);
    }
  }

  function fillModuleSelect() {
    const opts = ((DASH && DASH.modules) || [])
      .map((m) => '<option value="' + esc(m.id) + '">' + esc(m.title) + "</option>")
      .join("");
    $("lessonModule").innerHTML = opts;
    const q = $("questionModule");
    if (q) q.innerHTML = opts;

    const p = $("profileCard");
    if (p && ROLE === "student" && DASH && DASH.profile) {
      $("profileWhatsapp").value = DASH.profile.whatsapp || "";
      $("profilePhoto").value = DASH.profile.photoUrl || "";
      p.classList.remove("hidden");
    } else if (p) {
      p.classList.add("hidden");
    }
  }

  async function addLesson() {
    try {
      await call("saveLesson", TOKEN, {
        moduleId: v("lessonModule"),
        title: v("lessonTitle"),
        body: v("lessonBody"),
        videoUrl: v("lessonVideo"),
        resourceLinks: v("lessonLinks"),
        published: $("lessonPublished").checked
      });
      alert("Lección guardada.");
    } catch (e) {
      alert(e.message);
    }
  }

  async function logout() {
    if (TOKEN) {
      try {
        await call("logout", TOKEN);
      } catch (_) {}
    }
    TOKEN = "";
    ROLE = "";
    DASH = null;
    PREVIEW = false;
    $("app").classList.add("hidden");
    $("portalView").classList.remove("hidden");
    $("codeArea").classList.add("hidden");
    $("verifyBtn").classList.add("hidden");
    $("code").value = "";
    msg("");
  }

  function bindEvents() {
    $("sendBtn").addEventListener("click", sendCode);
    $("verifyBtn").addEventListener("click", verifyCode);
    $("studentPreview").addEventListener("click", togglePreview);
    $("logoutBtn").addEventListener("click", logout);
    $("addStudentBtn").addEventListener("click", addStudent);
    $("addModuleBtn").addEventListener("click", addModule);
    $("addLessonBtn").addEventListener("click", addLesson);
    $("addQuestionBtn").addEventListener("click", addQuestion);
    $("saveProfileBtn").addEventListener("click", saveProfile);

    $("app").addEventListener("click", (event) => {
      const btn = event.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === "open-module") openModule(btn.dataset.id);
      else if (action === "close-viewer") $("moduleViewer").classList.add("hidden");
      else if (action === "open-quiz") openQuiz(btn.dataset.id);
      else if (action === "close-quiz") $("quizArea").classList.add("hidden");
      else if (action === "send-quiz") sendQuiz(btn.dataset.id, Number(btn.dataset.total));
      else if (action === "status-student") statusStudent(btn.dataset.email);
    });
  }

  setPortalLinks();
  activateLiveModeUI();
  bindEvents();
})();
