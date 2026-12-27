/**
 * Puente JSON opcional para conectar el frontend alojado en GitHub Pages
 * con las funciones existentes del proyecto de Google Apps Script.
 *
 * Cómo activarlo:
 * 1. Pega este código al final de tu archivo Code.gs en Google Apps Script.
 * 2. Implementa una nueva versión de la aplicación web ("Implementar" > "Gestionar implementaciones").
 * 3. Copia la URL `/exec` en `API_URL` dentro de `config.js` en este repositorio.
 */
function doPost(e) {
  const ALLOWED_ACTIONS = {
    sendLoginCode: sendLoginCode,
    verifyLoginCode: verifyLoginCode,
    logout: logout,
    getDashboard: getDashboard,
    registerStudent: registerStudent,
    setStudentStatus: setStudentStatus,
    updateOwnProfile: updateOwnProfile,
    saveModule: saveModule,
    saveQuestion: saveQuestion,
    saveLesson: saveLesson,
    getModuleContent: getModuleContent,
    markLessonViewed: markLessonViewed,
    submitQuiz: submitQuiz,
    getQuizQuestions: getQuizQuestions,
    adminListStudents: adminListStudents
  };

  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = String(body.action || "");
    const args = Array.isArray(body.args) ? body.args : [];

    if (!Object.prototype.hasOwnProperty.call(ALLOWED_ACTIONS, action)) {
      return jsonResponse({ ok: false, error: "Acción no permitida." });
    }

    const data = ALLOWED_ACTIONS[action].apply(null, args);
    return jsonResponse({ ok: true, data: data });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
