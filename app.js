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
  if (user?.id !== session?.user?.id) { resetExam(); $("exam-list").hidden=false; $("exam-history-panel").hidden=false; $("admin-exam-details").replaceChildren(); $("admin-exams").replaceChildren(); }
  user = session?.user || null;

  $("auth-screen").hidden = !!user;
  $("app-screen").hidden = !user;

  if (!user) {
    $("admin-menu").hidden = true;
    document.querySelectorAll(".page form").forEach(
      form => form.reset()
    );
    document.querySelectorAll(
      '[id$="-list"], #quiz-content, #quiz-feedback, ' +
      '#module-content, ' +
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

let examRun = null, examGeneration = 0;
function resetExam() {
  examGeneration++;
  if (examRun) { clearInterval(examRun.timer); examRun = null; }
  $('exam-timer').textContent = '';
  $('exam-content').replaceChildren();
}
const examStatus = s => ({in_progress:'En cours',submitted:'En attente de correction',expired:'Temps écoulé',graded:'Corrigé'}[s] || s);
async function loadExams() {
  if (examRun && examRun.owner === user.id) return;
  const owner = user.id, gen = ++examGeneration;
  const [exams, history] = await Promise.all([
    db.from('mock_exams').select('*').eq('published',true).order('created_at'),
    db.rpc('get_mock_exam_history')
  ]).then(rs=>rs.map(check));
  if(user?.id!==owner || gen!==examGeneration) return;
  const root=clear('exam-list'), hist=clear('exam-history');
  if(!exams.length) root.textContent='Aucun examen disponible.';
  for(const e of exams){
    const item=card(root,e.title,`${e.subject} — ${e.duration_minutes} min\n${e.instructions||''}`);
    actionButton(item,history.some(h=>h.exam_id===e.id&&h.status==='in_progress')?'Reprendre':'Commencer',async()=>{
      if(examRun) return;
      if(!confirm('Commencer ou reprendre cet examen ? Le temps continue même si tu quittes la page.')) return;
      await beginExam(e.id);
    });
  }
  if(!history.length) hist.textContent='Aucune tentative.';
  for(const h of history){
    const item=card(hist,h.title,`${dateLabel(h.started_at)} — ${examStatus(h.status)}${h.score==null?'':` — ${h.score}/20`}`);
    actionButton(item,h.status==='in_progress'?'Reprendre':'Voir le corrigé',()=>h.status==='in_progress'?beginExam(h.exam_id):showExamCorrection(h.attempt_id,h.status,h.score));
  }
}
let examStarting=false;
async function beginExam(id){
  if(examStarting||examRun) return;
  examStarting=true;
  const owner=user.id, gen=++examGeneration;
  try{
    const a=check(await db.rpc('start_mock_exam',{p_exam_id:id}));
    const attempt=Array.isArray(a)?a[0]:a;
    const questions=check(await db.from('mock_exam_questions').select('*').eq('exam_id',id).order('position'));
    if(user?.id!==owner||gen!==examGeneration) return;
    const run={owner,attempt,questions,queue:Promise.resolve(),pending:new Map(),busy:false,failed:false};
    examRun=run;
    const root=clear('exam-content'); $('exam-list').hidden=true; $('exam-history-panel').hidden=true;
    const status=document.createElement('p'); status.setAttribute('role','status'); root.append(status);
    const controls=[];
    function save(q,value){
      if(examRun!==run||run.busy) return;
      run.pending.set(q.id,value); status.textContent='Enregistrement…';
      run.queue=run.queue.then(async()=>{
        if(examRun!==run||user?.id!==owner) return;
        try{check(await db.rpc('save_mock_exam_answer',{p_attempt_id:attempt.id,p_question_id:q.id,p_answer:value}));
          if(run.pending.get(q.id)===value) run.pending.delete(q.id);
          status.textContent=run.pending.size?'Enregistrement…':'Réponses enregistrées ✓';
        }catch(e){status.textContent='Réponse non enregistrée : '+e.message;}
      });
    }
    for(const q of questions){
      const item=card(root,`Question ${q.position} — ${q.points} pt(s)`,q.question);
      if(q.question_type==='qcm') q.options.forEach((opt,i)=>{
        const label=document.createElement('label'), input=document.createElement('input'); input.type='radio';input.name='exam-'+q.id;input.checked=attempt.answers?.[q.id]===i;
        input.addEventListener('change',()=>save(q,i)); label.append(input,document.createTextNode(String(opt)));item.append(label);controls.push(input);
      }); else {
        const input=document.createElement('textarea');input.maxLength=20000;input.value=attempt.answers?.[q.id]||'';input.setAttribute('aria-label',q.question);
        let delay;input.addEventListener('input',()=>{clearTimeout(delay);delay=setTimeout(()=>save(q,input.value),350);});
        input.addEventListener('change',()=>{clearTimeout(delay);save(q,input.value);});item.append(input);controls.push(input);
        q.flush=()=>{clearTimeout(delay);save(q,input.value);};
      }
    }
    const submit=document.createElement('button');submit.textContent='Remettre mon examen';root.append(submit);
    async function finish(expired=false){
      if(run.busy||examRun!==run) return;
      if(!expired){if(!confirm('Remettre définitivement cet examen ?')) return;questions.forEach(q=>q.flush?.());}
      run.busy=true;controls.forEach(c=>c.disabled=true);submit.disabled=true;
      await run.queue;
      if(examRun!==run||user?.id!==owner) return;
      if(!expired&&run.pending.size){run.busy=false;controls.forEach(c=>c.disabled=false);submit.disabled=false;status.textContent='Certaines réponses ne sont pas enregistrées. Modifie-les et réessaie.';return;}
      try{
        const result=check(await db.rpc('submit_mock_exam',{p_attempt_id:attempt.id}));
        if(examRun!==run) return;
        resetExam();$('exam-list').hidden=false;$('exam-history-panel').hidden=false;
        await loadExams();await showExamCorrection(attempt.id,result.status,result.score);
      }catch(e){run.busy=false;submit.disabled=false;status.textContent='Remise non confirmée : '+e.message; if(!expired)controls.forEach(c=>c.disabled=false);}
    }
    submit.onclick=()=>safe(()=>finish(Date.now()>=Date.parse(attempt.deadline_at)));
    function tick(){
      const seconds=Math.max(0,Math.ceil((Date.parse(attempt.deadline_at)-Date.now())/1000));
      $('exam-timer').textContent=`⏱ ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
      if(!seconds){clearInterval(run.timer);safe(()=>finish(true));}
    }
    run.timer=setInterval(tick,1000);tick();
  }finally{examStarting=false;}
}
async function showExamCorrection(id,status,score){
  if(examRun)return;
  const owner=user.id,gen=++examGeneration;
  const rows=check(await db.rpc('get_mock_exam_correction',{p_attempt_id:id}));
  const grades=status==='graded'?check(await db.rpc('get_mock_exam_grades',{p_attempt_id:id})):[];
  if(user?.id!==owner||gen!==examGeneration)return;
  const root=clear('exam-content');card(root,'Corrigé',score==null?'Note finale en attente de correction.':`Note : ${score}/20`);
  for(const q of rows){
    const answer=q.question_type==='qcm'?q.options[q.user_answer] : q.user_answer;
    const expected=q.question_type==='qcm'?q.options[q.correct_option]:q.expected_answer;
    const g=grades.find(g=>g.question_id===q.question_id);
    card(root,q.question,`Ta réponse : ${answer??'Sans réponse'}\nRéponse attendue : ${expected??''}\n${q.explanation||''}\n${q.grading_criteria||''}${g?`\nPoints : ${g.points_awarded}/${g.max_points}\n${g.feedback}`:q.question_type==='qcm'?`\n${q.correct?'Bonne réponse':'Réponse incorrecte'}`:''}`);
  }
  if(currentPage==='exams')root.scrollIntoView({block:'start'});
}
async function loadExamAdmin(){
  const owner=user.id;
  const rows=check(await db.rpc('get_pending_mock_exams'));
  if(user?.id!==owner||currentPage!=='admin')return;
  const root=clear('admin-exams');if(!rows.length)root.textContent='Aucun examen à corriger.';
  for(const a of rows){
    const item=card(root,a.display_name+' — '+a.title,`${a.remaining_questions}/${a.total_open_questions} à corriger`);
    actionButton(item,'Corriger',async()=>{
      const qs=check(await db.rpc('get_mock_exam_grading_details',{p_attempt_id:a.attempt_id}));
      if(user?.id!==owner||currentPage!=='admin')return;
      const panel=clear('admin-exam-details');
      card(panel,a.display_name,a.title);
      for(const q of qs){
        const c=card(panel,q.question,`Réponse : ${q.user_answer??'Sans réponse'}\nAttendu : ${q.expected_answer||''}\n${q.grading_criteria||''}\nBarème : ${q.max_points}`);
        const form=document.createElement('form'),points=document.createElement('input'),feedback=document.createElement('textarea'),btn=document.createElement('button'),msg=document.createElement('p');
        points.type='number';points.min=0;points.max=q.max_points;points.step='any';points.required=true;points.value=q.points_awarded??'';points.setAttribute('aria-label','Points attribués');feedback.placeholder='Commentaire';feedback.value=q.feedback||'';btn.textContent='Enregistrer les points';form.append(points,feedback,btn,msg);c.append(form);
        form.onsubmit=e=>{e.preventDefault();safe(async()=>{if(user?.id!==owner)return;check(await db.rpc('grade_mock_exam_answer',{p_attempt_id:a.attempt_id,p_question_id:q.question_id,p_points:Number(points.value),p_feedback:feedback.value}));msg.textContent='Points enregistrés ✓';});};
      }
      actionButton(panel,'Valider la note finale',async()=>{if(user?.id!==owner||!confirm('Valider définitivement la note ?'))return;const score=check(await db.rpc('finalize_mock_exam_grade',{p_attempt_id:a.attempt_id}));panel.replaceChildren();notify('Note finale : '+score+'/20');await loadExamAdmin();});
    });
  }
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

  await loadExamAdmin();
  await listPDFs("admin-documents", true);
}

// QUIZ INTERACTIFS
let quizGeneration = 0;
async function loadQuiz(preferredSubject = null) {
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
  if (preferredSubject) {
    if (![...select.options].some(option => option.value === preferredSubject)) { root.textContent = "Aucun quiz Excel disponible pour le moment."; return; }
    select.value = preferredSubject;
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



$("excel-quiz-btn").addEventListener("click", () => safe(async () => {
  await openPage("quiz");
  await loadQuiz("Excel");
}));
