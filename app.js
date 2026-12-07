"use strict";

const db = window.supabase.createClient(
  "https://gsvfpoxbumyigpkregwu.supabase.co",
  "sb_publishable_PbHPO7O93E4y8U_-9uX1ag_tH-caDdM"
);

const $ = id => document.getElementById(id);
let user = null;
let currentPage = "dashboard";

const titles = {
  dashboard: "Tableau de bord",
  modules: "Modules de formation",
  sheets: "Fiches de révision",
  quiz: "Quiz",
  excel: "Exercices Excel",
  exams: "Examens blancs",
  challenges: "Défis",
  leaderboard: "Classement",
  notes: "Mon bloc-notes",
  planning: "Mon planning",
  discussions: "Discussions",
  documents: "Documents PDF",
  notifications: "Notifications",
  profile: "Mon profil",
  admin: "Administration"
};

function notify(message) {
  $("app-message").textContent = message;
}

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function safe(action) {
  try {
    await action();
  } catch (error) {
    notify(error.message || "Une erreur est survenue.");
  }
}

function bindForm(id, action) {
  $(id).addEventListener("submit", event => {
    event.preventDefault();
    safe(action);
  });
}

function card(container, title, content) {
  const article = document.createElement("article");
  article.className = "item-card";

  const heading = document.createElement("h3");
  heading.textContent = title;

  const paragraph = document.createElement("p");
  paragraph.textContent = content;

  article.append(heading, paragraph);
  container.append(article);

  return article;
}

function actionButton(container, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => safe(action));
  container.append(button);
}

function clear(id) {
  const container = $(id);
  container.replaceChildren();
  return container;
}

function dateLabel(value) {
  return value
    ? new Date(value).toLocaleString("fr-FR")
    : "";
}

// CONNEXION

const members = {gloria:"Gloria", fabienne:"Fabienne", elphine:"Elphine", anais:"Anaïs", karine:"Karine", marceline:"Marceline", sandra:"Sandra", floriane:"Floriane"};
function memberName(email) {
  return members[email?.split("@")[0]] || "Membre";
}
$("auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("email").value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!Object.hasOwn(members, name)) {
    $("auth-message").textContent = "Prénom non reconnu.";
    return;
  }
  try {
    const { error } = await db.auth.signInWithPassword({
      email: name + "@unik-othentik.example",
      password: $("password").value
    });
    $("auth-message").textContent = error ? "Prénom ou code incorrect." : "";
    if (!error) $("auth-form").reset();
  } catch (error) {
    $("auth-message").textContent = "Connexion impossible. Réessaie.";
  }
});

$("logout-btn").addEventListener("click", () => {
  safe(async () => check(await db.auth.signOut()));
});

async function startSession(session) {
  user = session?.user || null;

  $("auth-screen").hidden = !!user;
  $("app-screen").hidden = !user;

  if (!user) {
    resetExcel();
    $("admin-menu").hidden = true;
    document.querySelectorAll(".page form").forEach(
      form => form.reset()
    );
    document.querySelectorAll(
      '[id$="-list"], #quiz-content, #quiz-feedback, ' +
      '#excel-grid, #excel-feedback, #module-content, ' +
      '#pending-sheets, #admin-discussions, #admin-documents'
    ).forEach(element => element.replaceChildren());
    return;
  }

  $("user-name").textContent = memberName(user.email);
  $("profile-email").value = memberName(user.email);

  const admin = await db.rpc("is_admin");
  $("admin-menu").hidden =
    !!admin.error || admin.data !== true;

  await openPage("dashboard");
}

db.auth.onAuthStateChange((event, session) => {
  setTimeout(() => {
    if (event === "PASSWORD_RECOVERY") {
      const password = prompt(
        "Choisis un nouveau mot de passe (8 caractères minimum)."
      );

      if (password && password.length >= 8) {
        safe(async () => {
          check(await db.auth.updateUser({ password }));
          await startSession(session);
          notify("Mot de passe modifié.");
        });
      } else {
        safe(async () => check(await db.auth.signOut()));
      }
      return;
    }

    if (event === "INITIAL_SESSION" ||
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT") {
      safe(() => startSession(session));
    }
  }, 0);
});

// NAVIGATION

async function openPage(page) {
  if (!user) return;

  currentPage = page;
  notify("");

  document.querySelectorAll(".page").forEach(section => {
    section.hidden = section.id !== "page-" + page;
  });

  document.querySelectorAll("#navigation button").forEach(
    button => button.classList.toggle(
      "active", button.dataset.page === page
    )
  );

  $("page-title").textContent = titles[page];
  $("sidebar").classList.remove("open");

  const loaders = {
    dashboard: loadDashboard,
    quiz: loadQuiz,
    excel: loadExcel,
    sheets: loadSheets,
    notes: loadNotes,
    planning: loadPlanning,
    discussions: loadDiscussions,
    profile: loadProfile,
    notifications: loadNotifications,
    leaderboard: loadLeaderboard,
    documents: loadDocuments,
    challenges: loadChallenges,
    exams: loadExams,
    admin: loadAdmin
  };

  if (loaders[page]) {
    await loaders[page]();
  }


}

document.querySelectorAll("#navigation button").forEach(
  button => button.addEventListener("click", () => {
    safe(() => openPage(button.dataset.page));
  })
);

$("menu-toggle").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

// TABLEAU DE BORD

async function loadDashboard() {
  const data = check(await db.rpc("get_dashboard"));
  const stats = Array.isArray(data) ? data[0] : data;

  $("stat-quiz").textContent = stats?.quiz_completed ?? 0;
  $("stat-excel").textContent = stats?.excel_completed ?? 0;
  $("stat-exams").textContent = stats?.exams_completed ?? 0;
  $("stat-points").textContent = stats?.challenge_points ?? 0;
}

// PROFIL

async function loadProfile() {
  const profile = check(
    await db.from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle()
  );

  $("profile-name").value = profile?.display_name || memberName(user.email);
  $("profile-email").value = memberName(user.email);
}

bindForm("profile-form", async () => {
  check(await db.from("profiles").upsert({
    id: user.id,
    display_name: $("profile-name").value.trim()
  }));

  $("user-name").textContent = $("profile-name").value;
  notify("Profil enregistré.");
});

// BLOC-NOTES

async function loadNotes() {
  const notes = check(
    await db.from("personal_notes")
      .select("*")
      .order("created_at", { ascending: false })
  );

  const container = clear("notes-list");

  if (!notes.length) {
    container.textContent = "Aucune note pour le moment.";
  }

  notes.forEach(note => {
    const item = card(container, note.title, note.content);

    actionButton(item, "Modifier", () => {
      $("note-title").value = note.title;
      $("note-content").value = note.content;
      $("note-form").dataset.editId = note.id;
      $("note-title").focus();
    });

    actionButton(item, "Supprimer", async () => {
      if (!confirm("Supprimer cette note ?")) return;

      check(await db.from("personal_notes")
        .delete().eq("id", note.id));

      await loadNotes();
    });
  });
}

bindForm("note-form", async () => {
  const values = {
    title: $("note-title").value.trim(),
    content: $("note-content").value
  };

  const id = $("note-form").dataset.editId;

  if (id) {
    check(await db.from("personal_notes")
      .update(values).eq("id", id));
  } else {
    check(await db.from("personal_notes").insert(values));
  }

  delete $("note-form").dataset.editId;
  $("note-form").reset();
  await loadNotes();
  notify("Note enregistrée.");
});

// PLANNING

async function loadPlanning() {
  const events = check(
    await db.from("personal_planning")
      .select("*")
      .order("planned_date")
      .order("planned_time")
  );

  const container = clear("planning-list");

  if (!events.length) {
    container.textContent = "Aucune activité prévue.";
  }

  events.forEach(event => {
    const item = card(
      container,
      (event.completed ? "✓ " : "") + event.title,
      event.planned_date + " " +
      (event.planned_time || "") + "\n" +
      (event.description || "")
    );

    actionButton(
      item,
      event.completed ? "À refaire" : "Terminé",
      async () => {
        check(await db.from("personal_planning")
          .update({ completed: !event.completed })
          .eq("id", event.id));

        await loadPlanning();
      }
    );

    actionButton(item, "Supprimer", async () => {
      if (!confirm("Supprimer cette activité ?")) return;

      check(await db.from("personal_planning")
        .delete().eq("id", event.id));

      await loadPlanning();
    });
  });
}

bindForm("planning-form", async () => {
  check(await db.from("personal_planning").insert({
    title: $("planning-title").value.trim(),
    planned_date: $("planning-date").value,
    planned_time: $("planning-time").value || null,
    description: $("planning-description").value
  }));

  $("planning-form").reset();
  await loadPlanning();
  notify("Activité ajoutée.");
});

// DISCUSSIONS

async function loadDiscussions() {
  const members = check(await db.rpc("get_group_members"));
  const memberNames = new Map(
    members.map(member => [member.id, member.display_name])
  );

  const messages = check(
    await db.from("discussions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100)
  );
  const container = clear("messages-list");

  messages.reverse().forEach(message => {
    const item = card(
      container,
message.user_id === user.id
        ? "Moi"
        : (memberNames.get(message.user_id) || "Membre du groupe"),
      message.message + "\n" + dateLabel(message.created_at)
    );

    if (message.user_id === user.id) {
      actionButton(item, "Supprimer", async () => {
        if (!confirm("Supprimer ce message ?")) return;

        check(await db.from("discussions")
          .delete().eq("id", message.id));

        await loadDiscussions();
      });
    }
  });

  container.scrollTop = container.scrollHeight;
}

bindForm("message-form", async () => {
  const message = $("message-content").value.trim();
  if (!message) return;

  check(await db.from("discussions").insert({ message }));

  $("message-form").reset();
  await loadDiscussions();
});

// FICHES DE REVISION

async function loadSheets(subject = null) {
  let query = db.from("revision_sheets")
    .select("*")
    .order("created_at", { ascending: false });

  if (subject) query = query.eq("subject", subject);

  const sheets = check(await query);
  const container = clear(
    subject ? "module-content" : "sheets-list"
  );

  if (!sheets.length) {
    container.textContent = "Aucune fiche disponible.";
  }

  sheets.forEach(sheet => {
    card(
      container,
      sheet.title,
      sheet.subject + "\n" +
      (sheet.approved ? "" : "En attente de validation\n") +
      sheet.content
    );
  });
}

bindForm("sheet-form", async () => {
  check(await db.from("revision_sheets").insert({
    title: $("sheet-title").value.trim(),
    subject: $("sheet-subject").value.trim(),
    content: $("sheet-content").value
  }));

  $("sheet-form").reset();
  await loadSheets();
  notify("Fiche envoyée pour validation.");
});

document.querySelectorAll(".module-card").forEach(button => {
  button.addEventListener("click", () => {
    safe(() => loadSheets(button.dataset.subject));
  });
});

// NOTIFICATIONS

async function loadNotifications() {
  const notifications = check(
    await db.from("notifications")
      .select("*")
      .order("scheduled_at")
  );

  const container = clear("notifications-list");

  notifications.forEach(notification => {
    const item = card(
      container,
      notification.title,
      notification.message + "\n" +
      dateLabel(notification.scheduled_at)
    );

    if (!notification.is_read) {
      actionButton(item, "Marquer comme lu", async () => {
        check(await db.from("notifications")
          .update({ is_read: true })
          .eq("id", notification.id));

        await loadNotifications();
      });
    }

    actionButton(item, "Supprimer", async () => {
      check(await db.from("notifications")
        .delete().eq("id", notification.id));

      await loadNotifications();
    });
  });
}

bindForm("reminder-form", async () => {
  check(await db.from("notifications").insert({
    title: $("reminder-title").value.trim(),
    message: $("reminder-message").value,
    scheduled_at: new Date(
      $("reminder-date").value
    ).toISOString()
  }));

  $("reminder-form").reset();
  await loadNotifications();
  notify("Rappel enregistré.");
});

// CLASSEMENT

async function loadLeaderboard() {
  const preference = check(
    await db.from("leaderboard_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle()
  );

  $("leaderboard-name").value =
    preference?.display_name || "";

  $("leaderboard-optin").checked =
    preference?.show_in_leaderboard || false;

  const ranking = check(await db.rpc("get_leaderboard"));
  const container = clear("leaderboard-list");

  (ranking || []).forEach(member => {
    card(
      container,
      "#" + member.ranking + " — " + member.display_name,
      member.total_points + " points"
    );
  });
}

bindForm("leaderboard-form", async () => {
  check(await db.from("leaderboard_preferences").upsert({
    user_id: user.id,
    display_name: $("leaderboard-name").value.trim(),
    show_in_leaderboard: $("leaderboard-optin").checked
  }));

  await loadLeaderboard();
  notify("Préférences enregistrées.");
});

// DOCUMENTS PDF

const bucket = db.storage.from("revision-pdf");

async function listPDFs(containerId, admin = false) {
  const container = clear(containerId);
  const folders = check(await bucket.list("", { limit: 100 }));

  for (const folder of folders) {
    if (folder.id) continue;

    const files = check(
      await bucket.list(folder.name, { limit: 100 })
    );

    for (const file of files) {
      if (!file.id) continue;

      const path = folder.name + "/" + file.name;
      const item = card(container, file.name, "Document PDF");

      actionButton(item, "Ouvrir", async () => {
        const data = check(
          await bucket.createSignedUrl(path, 60)
        );

        location.assign(data.signedUrl);
      });

      if (admin || folder.name === user.id) {
        actionButton(item, "Supprimer", async () => {
          if (!confirm("Supprimer ce PDF ?")) return;

          check(await bucket.remove([path]));
          await listPDFs(containerId, admin);
        });
      }
    }
  }
}

async function loadDocuments() {
  await listPDFs("documents-list");
}

bindForm("pdf-form", async () => {
  const file = $("pdf-file").files[0];

  if (!file || file.type !== "application/pdf") {
    throw new Error("Choisis un fichier PDF.");
  }

  if (file.size > 10485760) {
    throw new Error("Le PDF ne doit pas dépasser 10 Mo.");
  }

  const name = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = user.id + "/" + Date.now() + "-" + name;

  check(await bucket.upload(path, file, {
    contentType: "application/pdf",
    upsert: false
  }));

  $("pdf-form").reset();
  await loadDocuments();
  notify("Document partagé.");
});

// DEFIS

async function loadChallenges() {
  const challenges = check(
    await db.from("challenges").select("*")
  );

  const container = clear("challenge-list");

  if (!challenges.length) {
    container.textContent = "Aucun défi disponible.";
  }

  challenges.forEach(challenge => {
    card(
      container,
      challenge.title,
      challenge.description + "\n" +
      challenge.points + " points possibles"
    );
  });
}

// EXAMENS BLANCS

async function loadExams() {
  const exams = check(
    await db.from("mock_exams").select("*")
  );

  const container = clear("exam-list");

  if (!exams.length) {
    container.textContent = "Aucun examen disponible.";
  }

  exams.forEach(exam => {
    const item = card(
      container,
      exam.title,
      exam.subject + " — " + exam.duration_minutes + " min"
    );

    actionButton(item, "Consulter le sujet", () => {
      const content = clear("exam-content");
      card(content, exam.title, exam.instructions || "");
    });
  });
}

// ADMINISTRATION

async function loadAdmin() {
  const admin = check(await db.rpc("is_admin"));

  if (admin !== true) {
    await openPage("dashboard");
    return;
  }

  const sheets = check(
    await db.from("revision_sheets")
      .select("*").eq("approved", false)
  );

  const container = clear("pending-sheets");

  sheets.forEach(sheet => {
    const item = card(container, sheet.title, sheet.content);

    actionButton(item, "Approuver", async () => {
      check(await db.from("revision_sheets")
        .update({ approved: true })
        .eq("id", sheet.id));

      await loadAdmin();
    });
  });

  const messages = check(
    await db.from("discussions").select("*")
      .order("created_at", { ascending: false })
      .limit(100)
  );

  const discussions = clear("admin-discussions");

  messages.forEach(message => {
    const item = card(
      discussions,
      dateLabel(message.created_at),
      message.message
    );

    actionButton(item, "Supprimer", async () => {
      if (!confirm("Supprimer ce message ?")) return;

      check(await db.from("discussions")
        .delete().eq("id", message.id));

      await loadAdmin();
    });
  });

  await listPDFs("admin-documents", true);
}

// QUIZ INTERACTIFS
let quizGeneration = 0;
async function loadQuiz() {
  const generation = ++quizGeneration;
  const owner = user.id;
  const active = () => user?.id === owner && currentPage === "quiz" && generation === quizGeneration;
  const root = clear("quiz-content");
  if ($("quiz-feedback")) $("quiz-feedback").replaceChildren();
  root.textContent = "Chargement des questions…";
  const questions = check(await db.from("quiz_questions").select("id,subject,question,options").order("created_at"));
  if (!active()) return;
  root.replaceChildren();
  if (!questions.length) { root.textContent = "Aucune question disponible pour le moment."; return; }
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Module de formation");
  for (const subject of [...new Set(questions.map(q => q.subject))]) {
    const option = document.createElement("option"); option.value = subject; option.textContent = subject; select.append(option);
  }
  root.append(select);
  const stage = document.createElement("div");
  actionButton(root, "Commencer le quiz", () => {
    if (!active()) return;
    select.disabled = true;
    root.querySelector("button").disabled = true;
    const list = questions.filter(q => q.subject === select.value);
    let index = 0, score = 0;
    function render() {
      if (!active()) return;
      stage.replaceChildren();
      if (index === list.length) {
        const result = card(stage, "Quiz terminé !", `Score : ${score} / ${list.length}`);
        actionButton(result, "Recommencer ou changer de module", loadQuiz);
        return;
      }
      const q = list[index];
      const item = card(stage, `Question ${index + 1} / ${list.length}`, q.question);
      const choices = [];
      q.options.forEach((option, i) => {
        const label = document.createElement("label"); label.style.display = "block";
        const input = document.createElement("input"); input.type = "radio"; input.name = "quiz-answer"; input.value = String(i);
        label.append(input, document.createTextNode(" " + option)); item.append(label); choices.push(input);
      });
      const submit = document.createElement("button"); submit.type = "button"; submit.textContent = "Valider ma réponse"; item.append(submit);
      const feedback = document.createElement("p"); feedback.setAttribute("role", "status"); item.append(feedback);
      let locked = false;
      submit.addEventListener("click", () => safe(async () => {
        if (locked || !active()) return;
        const chosen = choices.find(c => c.checked);
        if (!chosen) { feedback.textContent = "Choisis une réponse."; return; }
        locked = true; submit.disabled = true; choices.forEach(c => c.disabled = true);
        let result;
        try { result = check(await db.rpc("submit_quiz_answer", {p_question_id:q.id,p_selected_option:Number(chosen.value)})); }
        catch (error) { if (active()) feedback.textContent = "Validation non confirmée. Quitte le quiz et réessaie si nécessaire."; throw error; }
        if (!active()) return;
        if (result.correct) score++;
        feedback.textContent = (result.correct ? "✓ Bonne réponse !" : "✗ Réponse incorrecte.") + "\nBonne réponse : " + q.options[result.correct_option] + "\n" + (result.explanation || "");
        feedback.style.whiteSpace = "pre-line";
        actionButton(item, index + 1 === list.length ? "Voir mon score" : "Question suivante", () => { index++; render(); });
      }));
    }
    render();
  });
  root.append(stage);
}


// EXCEL INTERACTIF
let excelGeneration = 0;
let excelState = null;
function resetExcel() {
  excelGeneration++;
  excelState = null;
  $("excel-workspace").hidden = true;
  $("excel-formula").value = "";
  $("selected-cell").textContent = "—";
  clear("excel-instructions");
  clear("excel-feedback");
  clear("excel-grid");
}
async function loadExcel() {
  resetExcel();
  const generation = excelGeneration, owner = user.id;
  const root = clear("excel-list");
  root.textContent = "Chargement…";
  const exercises = check(await db.from("excel_exercises").select("id,title,instructions,spreadsheet,difficulty").eq("published", true).order("title"));
  if (generation !== excelGeneration || user?.id !== owner || currentPage !== "excel") return;
  root.replaceChildren();
  if (!exercises.length) root.textContent = "Aucun exercice disponible.";
  for (const exercise of exercises) {
    const item = card(root, exercise.title, "Niveau : " + exercise.difficulty);
    actionButton(item, "Commencer / recommencer", () => {
      if (user?.id !== owner || currentPage !== "excel") return;
      if (excelState?.busy) return;
      startExcel(exercise);
    });
  }
}
function startExcel(exercise) {
  resetExcel();
  const sheet = exercise.spreadsheet;
  if (!Array.isArray(sheet?.columns) || !Array.isArray(sheet?.rows) || !Array.isArray(sheet?.editable_cells)) throw new Error("Format du tableau invalide.");
  const state = excelState = {exercise, owner:user.id, selected:null, answers:new Map(), drafts:new Map(), buttons:new Map(), cells:new Map(), busy:false};
  $("excel-instructions").textContent = exercise.instructions;
  $("excel-workspace").hidden = false;
  const table = $("excel-grid");
  const head = table.createTHead().insertRow();
  const corner = document.createElement("th"); head.append(corner);
  for (const col of sheet.columns) { const th = document.createElement("th"); th.scope="col"; th.textContent=col; head.append(th); }
  const body = table.createTBody();
  sheet.rows.forEach((row,i) => {
    const tr = body.insertRow();
    const th = document.createElement("th"); th.scope="row"; th.textContent=String(i+1); tr.append(th);
    sheet.columns.forEach((col,j) => {
      const td = tr.insertCell(), address = col + (i+1);
      td.dataset.address = address; state.cells.set(address,td);
      if (sheet.editable_cells.includes(address)) {
        const b = document.createElement("button"); b.type="button"; b.className="excel-cell"; b.textContent="?"; b.setAttribute("aria-label", "Cellule " + address); td.append(b); state.buttons.set(address,b);
        b.addEventListener("click", () => { if (!excelPicking()) selectExcelCell(address); });
      } else td.textContent = row[j] ?? "";
      td.addEventListener("pointerdown", e => beginExcelReference(e,address));
      td.addEventListener("pointerenter", () => extendExcelReference(address));
    });
  });
  selectExcelCell(sheet.editable_cells[0]);
}
function selectExcelCell(address) {
  const s = excelState;
  if (!s || s.busy || !s.buttons.has(address)) return;
  if (s.selected && !s.answers.has(s.selected)) s.drafts.set(s.selected,$("excel-formula").value);
  s.selected = address;
  for(const td of s.cells.values()) td.classList.remove("excel-reference");
  const answer = s.answers.get(address);
  $("selected-cell").textContent = address;
  $("excel-formula").value = answer?.formula ?? s.drafts.get(address) ?? "";
  $("excel-formula").disabled = !!answer;
  $("validate-formula").disabled = !!answer;
  for (const [key,b] of s.buttons) b.classList.toggle("excel-selected", key===address);
  $("excel-feedback").textContent = answer?.feedback ?? "Tape = puis clique sur les cellules à utiliser. Tu peux aussi sélectionner une plage.";
  if (!answer) $("excel-formula").focus();
}
async function validateExcel() {
  const s = excelState;
  if (!s || s.busy || !s.selected || s.answers.has(s.selected)) return;
  const address = s.selected, formula = $("excel-formula").value.trim();
  if (!formula.startsWith("=") || formula.length<2) { $("excel-feedback").textContent="Saisis une formule commençant par =."; return; }
  s.busy=true; $("validate-formula").disabled=true; $("excel-formula").disabled=true;
  const active=()=>excelState===s && user?.id===s.owner && currentPage==="excel";
  try {
    const result=check(await db.rpc("submit_excel_formula",{p_exercise_id:s.exercise.id,p_target_cell:address,p_formula:formula}));
    if (!active()) return;
    const feedback=(result.correct?"✓ Bonne réponse !":"✗ Réponse incorrecte.")+"\nFormules acceptées : "+result.accepted_formulas.join(" ou ")+"\n"+(result.explanation||"");
    s.answers.set(address,{formula,feedback,correct:result.correct});
    for(const td of s.cells.values()) td.classList.remove("excel-reference");
    const b=s.buttons.get(address); b.textContent=(result.correct?"✓ ":"✗ ")+formula; b.classList.add(result.correct?"excel-correct":"excel-wrong");
    $("excel-feedback").textContent=feedback;
    if(s.answers.size===s.buttons.size) $("excel-feedback").textContent += "\nExercice terminé : "+[...s.answers.values()].filter(a=>a.correct).length+" / "+s.buttons.size;
  } catch(error) {
    if(active()) $("excel-feedback").textContent="Validation non confirmée. "+(error.message||"Réessaie.");
  } finally {
    s.busy=false;
    if(active()) { const locked=s.answers.has(address); $("validate-formula").disabled=locked; $("excel-formula").disabled=locked; }
  }
}
$("validate-formula").addEventListener("click",()=>safe(validateExcel));
$("excel-formula").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();safe(validateExcel);}});

// Sélection de références dans les formules
let excelDrag = null;
function excelPicking() {
  const s=excelState, f=$("excel-formula");
  return !!(s && !s.busy && s.selected && !s.answers.has(s.selected) && f.value.startsWith("="));
}
function beginExcelReference(e,address) {
  if (!excelPicking() || e.button !== 0) return;
  e.preventDefault();
  const f=$("excel-formula"), s=excelState;
  const start=f.selectionStart ?? f.value.length, end=f.selectionEnd ?? start;
  excelDrag={s,first:address,last:address,before:f.value.slice(0,start),after:f.value.slice(end)};
  extendExcelReference(address);
}
function extendExcelReference(address) {
  const d=excelDrag;
  if (!d || d.s!==excelState || !excelPicking()) return;
  d.last=address;
  const f=$("excel-formula"), ref=d.first===address?address:d.first+":"+address;
  f.value=d.before+ref+d.after;
  f.setSelectionRange(d.before.length+ref.length,d.before.length+ref.length);
  const sheet=d.s.exercise.spreadsheet;
  const coords=a=>[sheet.columns.indexOf(a.replace(/\d+$/,"")),Number(a.match(/\d+$/)[0])];
  const [x,y]=coords(d.first),[xx,yy]=coords(address);
  for(const [key,td] of d.s.cells){const [c,r]=coords(key);td.classList.toggle("excel-reference",c>=Math.min(x,xx)&&c<=Math.max(x,xx)&&r>=Math.min(y,yy)&&r<=Math.max(y,yy));}
}
window.addEventListener("pointerup",()=>{if(!excelDrag)return;excelDrag=null;$("excel-formula").focus();});
window.addEventListener("pointercancel",()=>{excelDrag=null;});
$("excel-formula").addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.target.value="";for(const td of excelState?.cells.values()||[])td.classList.remove("excel-reference");}});
