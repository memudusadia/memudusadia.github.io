const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const state = JSON.parse(localStorage.getItem("portfolioAnalytics") || '{"visits":0,"events":{},"resumeViews":0,"resumeDownloads":0}');
state.visits += 1; localStorage.setItem("portfolioAnalytics", JSON.stringify(state));
function track(name) {
  state.events[name] = (state.events[name] || 0) + 1; localStorage.setItem("portfolioAnalytics", JSON.stringify(state));
  // GoatCounter custom event (shows up in the dashboard as e.g. "resume_view-en")
  const lang = document.documentElement.lang || "en";
  const path = /^resume_/.test(name) ? `${name}-${lang}` : name;
  if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title: path, event: true });
}
$$("[data-event]").forEach(el => el.addEventListener("click", () => track(el.dataset.event)));

const themeToggle = $("#themeToggle");
/* dark by default; light only if the visitor chose it */
document.body.classList.toggle("dark", localStorage.getItem("portfolioTheme") !== "light");
function updateTheme() { themeToggle.textContent = document.body.classList.contains("dark") ? "☾" : "☼" }
updateTheme();
themeToggle.addEventListener("click", () => { document.body.classList.toggle("dark"); localStorage.setItem("portfolioTheme", document.body.classList.contains("dark") ? "dark" : "light"); updateTheme() });

$("#menuBtn").addEventListener("click", () => $("#navLinks").classList.toggle("open"));
$$(".nav-links a").forEach(a => a.addEventListener("click", () => $("#navLinks").classList.remove("open")));

/* Scroll reveal: each element fades in once, then stops being watched.
   "settled" removes the stagger delay so later hovers react instantly. */
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    el.classList.add("visible");
    revealObserver.unobserve(el);
    el.addEventListener("transitionend", () => el.classList.add("settled"), { once: true });
  });
}, { threshold: .12, rootMargin: "0px 0px -40px 0px" });
$$(".reveal").forEach(el => revealObserver.observe(el));

const sections = $$("main section[id]"), navLinks = $$(".nav-links a");
const sectionObserver = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id)) });
}, { rootMargin: "-35% 0px -55% 0px" });
sections.forEach(s => sectionObserver.observe(s));

/* Project stack: as the next card slides over, the one underneath shrinks slightly */
const stackItems = $$(".stack-item");
stackItems.forEach((item, i) => item.style.setProperty("--i", i));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let stackTicking = false;
function updateStack() {
  stackTicking = false;
  if (reduceMotion.matches || window.innerWidth <= 650) return;
  stackItems.forEach((item, i) => {
    const next = stackItems[i + 1];
    const card = item.firstElementChild;
    if (!next) { card.style.setProperty("--shrink", 1); return; }
    const itemTop = item.getBoundingClientRect().top;
    const nextTop = next.getBoundingClientRect().top;
    const h = item.offsetHeight || 1;
    // 0 when the next card is a full card-height away, 1 when it fully covers this one
    const progress = Math.min(Math.max(1 - (nextTop - itemTop) / h, 0), 1);
    card.style.setProperty("--shrink", (1 - progress * 0.06).toFixed(4));
  });
}
window.addEventListener("scroll", () => {
  if (!stackTicking) { stackTicking = true; requestAnimationFrame(updateStack); }
}, { passive: true });
window.addEventListener("resize", updateStack);
updateStack();

/* ===== EVENT CANVAS (Publications) =====
   Red (ON) and blue (OFF) event points are born in one bright core and disperse outward,
   slowing down and fading. The cursor pushes nearby points aside as it moves. */
(function eventCanvas() {
  const canvas = $("#eventCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const section = canvas.parentElement;
  const ON = "222,92,104", OFF = "70,128,214";       // vivid red / vivid blue
  const MAX = 2600, RATE = 12;                       // live points, new points per frame
  const REPEL_R = 120, REPEL_F = 900;               // cursor radius (px) and push strength
  let W = 0, H = 0, ox = 0, oy = 0, pts = [], running = false, last = 0;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = { x: -9999, y: -9999 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = section.clientWidth; H = section.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the core sits near the right edge, away from the paper titles
    ox = W > 900 ? W * 0.9 : W * 0.85;
    oy = H * 0.45;
  }

  function spawn(now) {
    const a = Math.random() * Math.PI * 2;
    const reach = Math.min(W, H * 1.6) / 1100;       // scale the spread to the section size
    const speed = (30 + Math.random() ** 2 * 520) * reach;    // mostly slow, a few fast: dense core, wide spread
    return {
      x: ox + (Math.random() - .5) * 6, y: oy + (Math.random() - .5) * 6,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      on: Math.random() < .5, born: now, life: 3500 + Math.random() * 4500,
      s: Math.random() < .15 ? 4.4 : 3.1
    };
  }

  section.addEventListener("pointermove", e => {
    const r = section.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  });
  section.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });

  function step(now) {
    if (!running) return;
    const dt = Math.min((now - (last || now)) / 1000, .05); last = now;
    for (let k = 0; k < RATE && pts.length < MAX; k++) pts.push(spawn(now));

    ctx.clearRect(0, 0, W, H);
    // soft glow at the core
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, 140);
    g.addColorStop(0, "rgba(255,45,70,.22)"); g.addColorStop(.5, "rgba(20,110,255,.10)"); g.addColorStop(1, "rgba(20,110,255,0)");
    ctx.fillStyle = g; ctx.fillRect(ox - 140, oy - 140, 280, 280);

    let alive = 0;
    const drag = Math.pow(.62, dt);                 // points slow down as they travel
    for (const p of pts) {
      const age = (now - p.born) / p.life;
      if (age >= 1) continue;
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < REPEL_R * REPEL_R) {                 // cursor pushes points away
        const d = Math.sqrt(d2) || 1, f = (1 - d / REPEL_R) * REPEL_F * dt;
        p.vx += (dx / d) * f; p.vy += (dy / d) * f;
      }
      p.vx *= drag; p.vy *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const alpha = age < .08 ? age / .08 : 1 - (age - .08) / .92;
      ctx.fillStyle = `rgba(${p.on ? ON : OFF},${(alpha * .55).toFixed(3)})`;
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      pts[alive++] = p;
    }
    pts.length = alive;
    requestAnimationFrame(step);
  }

  function drawStatic() {           // reduced motion: one still frame of the dispersed cloud
    ctx.clearRect(0, 0, W, H);
    for (let k = 0; k < 900; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() ** 1.8 * Math.min(W, H) * .55;
      ctx.fillStyle = `rgba(${Math.random() < .5 ? ON : OFF},${.2 + Math.random() * .5})`;
      ctx.fillRect(ox + Math.cos(a) * r, oy + Math.sin(a) * r, 3.1, 3.1);
    }
  }

  resize();
  window.addEventListener("resize", () => { resize(); if (reduce) drawStatic(); });
  if (reduce) { drawStatic(); return; }
  new IntersectionObserver(([e]) => {      // only animate while the section is on screen
    if (e.isIntersecting && !running) { running = true; last = 0; requestAnimationFrame(step); }
    else if (!e.isIntersecting) running = false;
  }).observe(section);
})();

/* Placeholder links (href="#", e.g. paper PDFs not uploaded yet): do nothing instead of jumping to the top */
$$('a[href="#"]').forEach(a => {
  a.addEventListener("click", e => e.preventDefault());
  a.setAttribute("aria-disabled", "true");
});

const backTop = $("#backTop");
window.addEventListener("scroll", () => backTop.classList.toggle("show", window.scrollY > window.innerHeight * 1.5), { passive: true });
backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

/* Contact form: sends through FormSubmit (works on GitHub Pages, no backend) */
const contactForm = $("#contactForm"), formStatus = $("#formStatus");
// FormSubmit endpoint, assembled here so the email address is not readable in the HTML
const FORM_ENDPOINT = "https://formsubmit.co/ajax/" + atob("c2FkaWEubWVtdWR1") + "@" + atob("Z21haWwuY29t");
function setStatus(key, cls) {
  formStatus.textContent = I18N[currentLang][key];
  formStatus.className = "form-status " + (cls || "");
}
contactForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!contactForm.checkValidity()) { setStatus("contact.form.invalid", "err"); contactForm.reportValidity(); return; }
  const btn = contactForm.querySelector("button[type=submit]");
  btn.disabled = true; setStatus("contact.form.sending");
  try {
    const res = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Accept": "application/json" },
      body: new FormData(contactForm)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false || data.success === "false") throw new Error(data.message || res.status);
    setStatus("contact.form.sent", "ok"); track("contact_submit"); contactForm.reset();
  } catch (err) {
    setStatus("contact.form.error", "err");
  } finally {
    btn.disabled = false;
  }
});
$("#year").textContent = new Date().getFullYear();

/* ===== LANGUAGE / I18N ===== */
const I18N = {
  en: {
    "nav.home": "Home", "nav.about": "About", "nav.education": "Education", "nav.career": "Experience",
    "nav.research": "Publications", "nav.projects": "Projects", "nav.blog": "Blog",
    "nav.skills": "Skills",
    "contact.cv.short": "Need my CV? It’s available on request.",
    "contact.cv.title": "Looking for my CV?",
    "contact.cv.text": "My CV is available on request. Send me a short message with your name and organisation, and I’ll share it with you directly.",
    "contact.cv.button": "Request my CV →",
    "contact.cv.prefill": "Hello Memudu Sadia, I would like to request your CV. I am [name] from [organisation].",
    "contact.form.namePh": "Your name",
    "contact.form.emailPh": "you@example.com",
    "contact.form.messagePh": "How can I help?",
    "skills.g.robotics": "Robotics",
    "tag.simulation": "Simulation",
    "tag.webDesign": "Web Design",
    "tag.deployment": "Model Deployment",
    "tag.dataViz": "Data Analysis &amp; Visualization",
    "tag.wrangling": "Data Wrangling",
    "tag.modelOpt": "Model Optimization",
    "tag.nlp": "Natural Language Processing (NLP)",
    "tag.llm": "Large Language Models (LLMs)",
    "tag.ml": "Machine Learning",
    "skills.g.cloud": "Cloud &amp; MLOps",
    "skills.g.languages": "Languages &amp; Libraries",
    "skills.g.frameworks": "Frameworks",
    "skills.ml.blurb": "Models that learn, from classic ML to deep learning and language models.",
    "skills.ml.title": "Machine Learning &amp; AI",
    "skills.label": "SKILLS",
    "skills.cv.title": "Computer Vision &amp; Robotics",
    "skills.cv.blurb": "Teaching machines and robots to see: detection, recognition and real-time perception.",
    "skills.neuro.title": "Neuro&shy;morphic AI",
    "skills.neuro.blurb": "Brain-inspired perception that runs on a tiny energy budget.",
    "skills.data.title": "Data Science &amp; Analytics",
    "skills.data.blurb": "From raw data to models and insights people can act on.",
    "skills.eng.title": "Cloud, MLOps &amp; Tools",
    "skills.eng.blurb": "Taking models from notebook to production, and keeping them there.",
    "skills.g.tasks": "Tasks",
    "skills.g.libraries": "Libraries",
    "skills.g.sensing": "Sensing",
    "skills.g.models": "Models",
    "skills.g.hardware": "Hardware",
    "skills.g.methods": "Methods",
    "skills.g.stack": "Stack",
    "skills.g.viz": "Visualization",
    "skills.g.building": "Building",
    "skills.g.collection": "Data Collection",
    "skills.g.workflow": "Workflow",
    "tag.faceRecognition": "Face Recognition",
    "tag.maskDetection": "Mask Detection",
    "tag.videoStreams": "Video &amp; IP Camera Streams",
    "tag.eventVision": "Event-based Vision",
    "tag.snn": "Spiking Neural Networks",
    "tag.async": "Asynchronous Processing",
    "tag.neuroHw": "Neuromorphic Hardware",
    "tag.efficientInference": "Energy-efficient Inference",
    "tag.anomaly": "Anomaly Detection",
    "tag.autoencoders": "Autoencoders",
    "tag.eda": "Exploratory Data Analysis",
    "tag.scraping": "Web Scraping",
    "tag.pipelines": "Automated Pipelines", "nav.contact": "Contact", "nav.resume": "Resume",
    "hero.im": "I'm",
    "hero.subtitle": "Data Scientist &amp; Computer Vision Engineer",
    "hero.intro": "I'm a researcher and tool-builder working on <span class='hl hl-teal'>computer vision</span> and <span class='hl hl-blue'>brain&#8209;inspired AI</span>, designing systems that sense and learn under real hardware constraints, and building the data tools that make that research possible. As a <span class='hl hl-yellow'>data scientist</span>, I turn complex data into models and insights that drive real decisions.",
    "profile.now": "Now", "profile.nowValue": "Computer Vision Engineer, IMRA Europe",
    "profile.phd": "PhD", "profile.phdValue": "Université Côte d'Azur",
    "profile.focus": "Focus", "profile.focusValue": "Event-based vision · Spiking neural networks · Data science",
    "profile.languages": "Languages", "profile.languagesValue": "English · French",
    "about.label": "ABOUT",
    "about.title1": "Data Scientist", "about.title2": "Computer Vision Engineer",
    "about.greeting": "Hello !!",
    "about.p1": "I'm <b>Memudu Sadia</b>, though many people know me as <span>Anike Sadia</span>, a name that joins my Yoruba <i>oriki</i> with my first name.",
    "about.p2": "Everything started with my final-year student project, my first computer vision system. Since then, I have always wanted to deepen my knowledge in data science, and later I became interested in building energy-efficient, bio-inspired computer vision applications.",
    "about.p3": "I work across two worlds that feed each other. As a data scientist, I clean, explore and model data until it tells a story someone can act on. As a computer vision engineer and researcher, I build brain-inspired perception systems, using event cameras and spiking neural networks to react in real time on hardware where every milliwatt counts.",
    "about.p4": "Outside of work, you'll find me watching documentaries, reading or exploring new places. For someone who teaches machines to see, photography might not be a coincidence.",
    "edu.label": "EDUCATION",
    "edu.item1.degree": "B.Sc. Computer Science",
    "edu.item1.desc": "Undergraduate foundation in computer science, mathematics and statistical thinking.",
    "edu.item2.degree": "MSc Data Science &amp; Artificial Intelligence",
    "edu.item2.desc": "Advanced academic training in data science, machine learning and artificial intelligence.",
    "edu.item3.degree": "PhD Research, EDSTIC",
    "edu.item3.desc": "Doctoral research in computer vision, neuromorphic computing, spiking neural networks, and energy-efficient AI embedded systems.",
    "career.label": "EXPERIENCE",
    "career.job1.title": "Computer Vision Engineer",
    "career.job1.desc": "Developed energy-efficient object detection systems using spiking neural networks (SNN) and event cameras.",
    "career.job2.title": "Data Science Intern",
    "career.job2.desc": "Built a deep learning–based time-series autoencoder to detect anomalies and uncover hidden patterns in well-log data.",
    "career.job3.title": "Data Science Intern",
    "career.job3.desc": "Designed an automated pipeline for efficient quality control, validation, and propagation of wellbore data.",
    "career.job4.title": "Junior Computer Vision Engineer",
    "career.job4.desc": "Developed a computer vision algorithm and end-to-end pipeline that improved object recognition accuracy while reducing processing time.",
    "career.job5.title": "Computer Vision Intern",
    "career.job5.desc": "Contributed to DeepStack, an open-source AI server, building and testing object detection and face recognition models exposed as REST APIs.",
    "career.job6.title": "Data Scientist",
    "career.job6.desc": "Built and tested APIs and developed a predictive machine learning model to estimate customers’ likelihood of subscribing to a bank deposit product.",
    "career.job7.title": "Data Science Intern",
    "career.job7.desc": "Leveraged analytical methods to uncover business insights, develop actionable recommendations, and translate customers’ needs into clearly defined requirements.",
    "research.label": "PUBLICATIONS",
    "research.focus": "Energy-efficient AI applications with <strong class=\"f-event\">event cameras</strong>, <strong class=\"f-snn\">spiking neural networks</strong> &amp; <strong class=\"f-neuro\">neuromorphic hardware</strong>.",
    "research.card1.title": "Event-based Vision", "research.card1.desc": "Event cameras and event-driven perception for high-speed visual sensing.",
    "research.card2.title": "Spiking Neural Networks", "research.card2.desc": "Brain-inspired models for efficient, event-driven learning.",
    "research.card3.title": "Neuromorphic Edge AI", "research.card3.desc": "Low-latency intelligent systems designed for constrained hardware.",
    "projects.label": "PROJECTS",
    "blog.label": "BLOG", "blog.title": "Tutorials I've written for the community", "blog.all": "All articles on Medium",
    "projects.filter.all": "All", "projects.filter.personal": "Personal Projects", "projects.filter.blogs": "Blogs",
    "projects.type.blog": "BLOG", "projects.type.project": "PROJECT", "projects.type.personalTechnical": "PERSONAL / TECHNICAL",
    "projects.card1.title": "Skorch: Hyper-parameter Tuning with PyTorch",
    "projects.card1.desc": "An easy step-by-step tutorial on fine-tuning PyTorch convolutional neural network parameters with Skorch.",
    "projects.card1.link": "Read research →",
    "projects.card2.title": "Face Mask Detection System",
    "projects.card2.desc": "A Flask web application that checks whether people in an uploaded image are wearing a face mask correctly, incorrectly, or not at all. Faces are located with an OpenCV Haar-cascade detector, then each one is classified by a TensorFlow model trained on the MaskedFace-Net dataset. The result frames every face in a colour that matches its status and counts how many faces fall into each category. A separate script runs the same detection on live webcam video.",
    "projects.card2.link": "Project notes →",
    "projects.card3.title": "Student Attendance Facial Recognition System",
    "projects.card3.desc": "A desktop application with a Tkinter interface that automates class attendance with face recognition. Each student registers their name and ID, and the system captures 50 face images with an OpenCV Haar-cascade detector to train an LBPH face recognizer. When a registered student appears in front of the camera, they are recognised, their attendance is saved to a CSV file and the list is emailed to the lecturer.",
    "projects.card3.link": "Project profile →",
    "projects.card4.title": "Insurance Charges Web Application",
    "projects.card4.desc": "A Flask web application, deployed on Heroku, that estimates a person's medical insurance charges from their age, sex, BMI, number of children, smoking status and region. A Random Forest regression model, trained on a public insurance dataset and saved with Pickle, returns the prediction as soon as the form is submitted. The interface is built from scratch in HTML and CSS.",
    "projects.card4.link": "Project profile →",
    "projects.card5.title": "Object Detection with IP Camera Using DeepStack",
    "projects.card5.desc": "A technical tutorial demonstrating an IP-camera workflow with DeepStack and OpenCV to detect objects in camera feeds.",
    "projects.card6.title": "DeepStack UI — Object detection with zero code",
    "projects.card6.desc": "A technical tutorial article on how to use DeepStack-UI with zero-code for object detection.",
    "projects.card6.link": "Read article →",
    "projects.card7.title": "Web scraping: How to extract a table using Python and Beautiful Soup",
    "projects.card7.desc": "A technical tutorial article on how to extract meaningful information from a website using BeautifulSoup, Pandas and Requests.",
    "projects.card8.title": "No-code AI-detection automation with DeepStack and Node-RED",
    "projects.card8.desc": "A technical article on how to implement your AI automation process with no code using DeepStack and Node-RED.",
    "projects.card9.title": "Creating a Select Tag in a Web Application using Flask Python",
    "projects.card9.desc": "A tutorial on how to insert a select tag in a web application with Flask.",
    "tag.eventCameras": "Event Cameras", "tag.objectDetection": "Object Detection", "tag.neuromorphic": "Neuromorphic",
    "tag.timeSeries": "Time Series", "tag.dataScience": "Data Science", "tag.deepLearning": "Deep Learning",
    "tag.computerVision": "Computer Vision", "tag.predictiveModel": "Predictive Model", "tag.vision": "Vision", "tag.opencv": "OpenCV",
    "tag.randomForest": "Random Forest", "tag.visualization": "Visualization",
    "contact.label": "CONTACT",
    "contact.heading": "Let’s turn data and computer vision into something meaningful.",
    "contact.cta": "Start a conversation →",
    "contact.form.name": "Name", "contact.form.email": "Email", "contact.form.message": "Message", "contact.form.submit": "Send message →",
    "contact.form.sending": "Sending…", "contact.form.sent": "Thank you! Your message has been sent. I'll get back to you soon.",
    "contact.form.error": "Sorry, the message could not be sent. Please try again in a moment, or reach me on LinkedIn.",
    "contact.form.invalid": "Please fill in your name, a valid email and a message.",
    "hero.chip.speaker": "Speaker · IEEE AICAS 2026", "hero.chip.viewCv": "View CV", "hero.chip.downloadCv": "Download CV",
    "hero.chip.papers": "papers · 2025–26",
    "projects.kicker": "Selected work. Scroll through the stack.", "projects.writing": "Writing",
    "projects.link.github": "View on GitHub", "projects.link.article": "Read the article",
    "projects.card2.kind": "Computer Vision", "projects.card2.hook": "Public health, in real time",
    "projects.card3.kind": "Computer Vision", "projects.card3.hook": "No more paper registers",
    "projects.card4.kind": "Data Science", "projects.card4.hook": "From personal data to a price",
    "footer.rights": "Memudu Sadia. All Rights Reserved"
  },
  fr: {
    "nav.home": "Accueil", "nav.about": "À propos", "nav.education": "Formation", "nav.career": "Expérience",
    "nav.research": "Publications", "nav.projects": "Projets", "nav.blog": "Blog",
    "nav.skills": "Compétences",
    "contact.cv.short": "Besoin de mon CV ? Il est disponible sur demande.",
    "contact.cv.title": "Vous souhaitez mon CV ?",
    "contact.cv.text": "Mon CV est disponible sur demande. Envoyez-moi un court message avec votre nom et votre organisation, et je vous le transmettrai directement.",
    "contact.cv.button": "Demander mon CV →",
    "contact.cv.prefill": "Bonjour Memudu Sadia, je souhaiterais recevoir votre CV. Je suis [nom], de [organisation].",
    "contact.form.namePh": "Votre nom",
    "contact.form.emailPh": "vous@exemple.com",
    "contact.form.messagePh": "Comment puis-je vous aider ?",
    "skills.g.robotics": "Robotique",
    "tag.simulation": "Simulation",
    "tag.webDesign": "Design web",
    "tag.deployment": "Déploiement de modèles",
    "tag.dataViz": "Analyse &amp; visualisation de données",
    "tag.wrangling": "Préparation des données",
    "tag.modelOpt": "Optimisation de modèles",
    "tag.nlp": "Traitement du langage naturel (NLP)",
    "tag.llm": "Grands modèles de langage (LLM)",
    "tag.ml": "Machine learning",
    "skills.g.cloud": "Cloud &amp; MLOps",
    "skills.g.languages": "Langages &amp; bibliothèques",
    "skills.g.frameworks": "Frameworks",
    "skills.ml.blurb": "Des modèles qui apprennent, du machine learning classique au deep learning et aux modèles de langage.",
    "skills.ml.title": "Machine learning &amp; IA",
    "skills.label": "COMPÉTENCES",
    "skills.cv.title": "Vision par ordinateur &amp; robotique",
    "skills.cv.blurb": "Apprendre aux machines et aux robots à voir : détection, reconnaissance et perception en temps réel.",
    "skills.neuro.title": "IA neuro&shy;morphique",
    "skills.neuro.blurb": "Une perception bio-inspirée qui fonctionne avec un tout petit budget énergétique.",
    "skills.data.title": "Science des données &amp; analyse",
    "skills.data.blurb": "Des données brutes aux modèles et aux analyses sur lesquels on peut agir.",
    "skills.eng.title": "Cloud, MLOps &amp; outils",
    "skills.eng.blurb": "Faire passer les modèles du notebook à la production, et les y maintenir.",
    "skills.g.tasks": "Tâches",
    "skills.g.libraries": "Bibliothèques",
    "skills.g.sensing": "Capteurs",
    "skills.g.models": "Modèles",
    "skills.g.hardware": "Matériel",
    "skills.g.methods": "Méthodes",
    "skills.g.stack": "Outils",
    "skills.g.viz": "Visualisation",
    "skills.g.building": "Développement",
    "skills.g.collection": "Collecte de données",
    "skills.g.workflow": "Méthode de travail",
    "tag.faceRecognition": "Reconnaissance faciale",
    "tag.maskDetection": "Détection de masques",
    "tag.videoStreams": "Flux vidéo &amp; caméras IP",
    "tag.eventVision": "Vision événementielle",
    "tag.snn": "Réseaux de neurones à impulsions",
    "tag.async": "Traitement asynchrone",
    "tag.neuroHw": "Matériel neuromorphique",
    "tag.efficientInference": "Inférence économe en énergie",
    "tag.anomaly": "Détection d'anomalies",
    "tag.autoencoders": "Autoencodeurs",
    "tag.eda": "Analyse exploratoire des données",
    "tag.scraping": "Web scraping",
    "tag.pipelines": "Pipelines automatisés", "nav.contact": "Contact", "nav.resume": "Mon CV",
    "hero.im": "Je suis",
    "hero.subtitle": "Data Scientist &amp; Ingénieure en Vision par Ordinateur",
    "hero.intro": "Je suis chercheuse et conceptrice d'outils, spécialisée en <span class='hl hl-teal'>vision par ordinateur</span> et en <span class='hl hl-blue'>IA bio-inspirée</span>. Je conçois des systèmes capables de percevoir et d'apprendre sous de vraies contraintes matérielles, et je construis les outils de données qui rendent cette recherche possible. En tant que <span class='hl hl-yellow'>data scientist</span>, je transforme des données complexes en modèles et en analyses qui guident de vraies décisions.",
    "profile.now": "Actuellement", "profile.nowValue": "Ingénieure en vision par ordinateur, IMRA Europe",
    "profile.phd": "Doctorat", "profile.phdValue": "Université Côte d'Azur",
    "profile.focus": "Domaines", "profile.focusValue": "Vision événementielle · Réseaux de neurones à impulsions · Science des données",
    "profile.languages": "Langues", "profile.languagesValue": "Anglais · Français",
    "about.label": "À PROPOS",
    "about.title1": "Data Scientist", "about.title2": "Ingénieure en Vision par Ordinateur",
    "about.greeting": "Bonjour !!",
    "about.p1": "Je suis <b>Memudu Sadia</b>, mais beaucoup me connaissent sous le nom d'<span>Anike Sadia</span>, un nom qui unit mon <i>oriki</i> yoruba à mon prénom.",
    "about.p2": "Tout a commencé avec mon projet de fin d’études, mon premier système de vision par ordinateur. Depuis, j’ai toujours voulu approfondir mes connaissances en science des données, puis je me suis intéressée à la conception d’applications de vision par ordinateur bio-inspirées et économes en énergie.",
    "about.p3": "Je travaille entre deux mondes qui se nourrissent l'un l'autre. En tant que data scientist, je nettoie, explore et modélise les données jusqu'à ce qu'elles racontent une histoire sur laquelle on peut agir. En tant qu'ingénieure et chercheuse en vision par ordinateur, je conçois des systèmes de perception bio-inspirés, avec des caméras événementielles et des réseaux de neurones à impulsions, capables de réagir en temps réel sur du matériel où chaque milliwatt compte.",
    "about.p4": "En dehors du travail, vous me trouverez devant un documentaire, plongée dans un livre ou en train d'explorer de nouveaux lieux. Pour quelqu'un qui apprend aux machines à voir, la photographie n'est peut-être pas un hasard.",
    "edu.label": "FORMATION",
    "edu.item1.degree": "Licence en informatique",
    "edu.item1.desc": "Formation universitaire de base en informatique, mathématiques et pensée statistique.",
    "edu.item2.degree": "Master Science des Données &amp; Intelligence Artificielle",
    "edu.item2.desc": "Formation académique avancée en science des données, apprentissage automatique et intelligence artificielle.",
    "edu.item3.degree": "Doctorat, EDSTIC",
    "edu.item3.desc": "Recherche doctorale en vision par ordinateur, informatique neuromorphique, réseaux de neurones à impulsions et systèmes embarqués IA économes en énergie.",
    "career.label": "EXPÉRIENCE",
    "career.job1.title": "Ingénieure en vision par ordinateur",
    "career.job1.desc": "Développement de systèmes de détection d'objets économes en énergie à l'aide de réseaux de neurones à impulsions (SNN) et de caméras événementielles.",
    "career.job2.title": "Stagiaire en science des données",
    "career.job2.desc": "Conception d'un autoencodeur de séries temporelles basé sur le deep learning pour détecter des anomalies et révéler des motifs cachés dans des données de diagraphie de puits.",
    "career.job3.title": "Stagiaire en science des données",
    "career.job3.desc": "Conception d'un pipeline automatisé pour le contrôle qualité, la validation et la propagation efficaces des données de puits.",
    "career.job4.title": "Ingénieure junior en vision par ordinateur",
    "career.job4.desc": "Développement d'un algorithme de vision par ordinateur et d'un pipeline de bout en bout améliorant la précision de reconnaissance d'objets tout en réduisant le temps de traitement.",
    "career.job5.title": "Stagiaire en vision par ordinateur",
    "career.job5.desc": "Contribution à DeepStack, un serveur d'IA open-source, en développant et testant des modèles de détection d'objets et de reconnaissance faciale exposés via des API REST.",
    "career.job6.title": "Data scientist",
    "career.job6.desc": "Développement et test d'API, et conception d'un modèle prédictif de machine learning pour estimer la probabilité qu'un client souscrive à un produit de dépôt bancaire.",
    "career.job7.title": "Stagiaire en science des données",
    "career.job7.desc": "Utilisation de méthodes analytiques pour dégager des insights métier, formuler des recommandations concrètes et traduire les besoins clients en exigences clairement définies.",
    "research.label": "PUBLICATIONS",
    "research.focus": "Des applications d'IA économes en énergie avec les <strong class=\"f-event\">caméras événementielles</strong>, les <strong class=\"f-snn\">réseaux de neurones à impulsions</strong> et le <strong class=\"f-neuro\">matériel neuromorphique</strong>.",
    "research.card1.title": "Vision par événements", "research.card1.desc": "Caméras événementielles et perception événementielle pour une détection visuelle à grande vitesse.",
    "research.card2.title": "Réseaux de neurones à impulsions", "research.card2.desc": "Modèles bio-inspirés pour un apprentissage efficace et événementiel.",
    "research.card3.title": "IA neuromorphique embarquée", "research.card3.desc": "Systèmes intelligents à faible latence conçus pour du matériel contraint.",
    "projects.label": "PROJETS",
    "blog.label": "BLOG", "blog.title": "Des tutoriels écrits pour la communauté", "blog.all": "Tous mes articles sur Medium",
    "projects.filter.all": "Tous", "projects.filter.personal": "Projets personnels", "projects.filter.blogs": "Blogs",
    "projects.type.blog": "BLOG", "projects.type.project": "PROJET", "projects.type.personalTechnical": "PERSONNEL / TECHNIQUE",
    "projects.card1.title": "Skorch : Optimisation des hyperparamètres avec PyTorch",
    // "projects.card1.link": "Lire la recherche →",
    "projects.card2.title": "Système de détection des masques faciaux",

    "projects.card2.desc": "Une application web Flask qui vérifie si les personnes présentes sur une image portent un masque correctement, incorrectement ou pas du tout. Les visages sont localisés avec un détecteur Haar-cascade d’OpenCV, puis chacun est classé par un modèle TensorFlow entraîné sur le jeu de données MaskedFace-Net. Le résultat encadre chaque visage d’une couleur correspondant à son statut et compte le nombre de visages dans chaque catégorie. Un script séparé applique la même détection à la vidéo d’une webcam en temps réel.",

    "projects.card2.link": "Notes du projet →",

    "projects.card3.title": "Système de gestion des présences des étudiants par reconnaissance faciale",

    "projects.card3.desc": "Une application de bureau avec une interface Tkinter qui automatise l’appel en classe grâce à la reconnaissance faciale. Chaque étudiant enregistre son nom et son identifiant, puis le système capture 50 images de son visage avec un détecteur Haar-cascade d’OpenCV pour entraîner un modèle de reconnaissance LBPH. Lorsqu’un étudiant enregistré se présente devant la caméra, il est reconnu, sa présence est enregistrée dans un fichier CSV et la liste est envoyée par e-mail à l’enseignant.",

    "projects.card3.link": "Profil du projet →",

    "projects.card4.title": "Application web de prédiction des frais d’assurance",

    "projects.card4.desc": "Une application web Flask, déployée sur Heroku, qui estime les frais d’assurance santé d’une personne à partir de son âge, son sexe, son IMC, son nombre d’enfants, son statut de fumeur et sa région. Un modèle de régression Random Forest, entraîné sur un jeu de données public et sauvegardé avec Pickle, renvoie la prédiction dès l’envoi du formulaire. L’interface est construite de zéro en HTML et CSS.",

    "projects.card4.link": "Profil du projet →",
    "projects.card5.title": "Détection d’objets avec une caméra IP à l’aide de DeepStack",

    "projects.card5.desc": "Un tutoriel technique présentant une méthode utilisant une caméra IP, DeepStack et OpenCV pour détecter des objets à partir des flux vidéo de la caméra.",

    "projects.card6.title": "DeepStack UI — Détection d’objets sans programmation",

    "projects.card6.desc": "Un tutoriel technique expliquant comment utiliser DeepStack-UI pour effectuer de la détection d’objets sans écrire de code.",

    "projects.card6.link": "Lire l’article →",

    "projects.card1.desc": "Un tutoriel simple et détaillé expliquant comment ajuster les paramètres d’un réseau neuronal convolutif (CNN) avec PyTorch à l’aide de Skorch.",

    "projects.card1.link": "Lire la recherche →",
    "projects.card7.title": "Web scraping : Comment extraire un tableau avec Python et Beautiful Soup",
    "projects.card7.desc": "Un tutoriel technique expliquant comment extraire des informations pertinentes d’un site web à l’aide de BeautifulSoup, Pandas et Requests.",

    "projects.card8.title": "Automatisation de la détection par IA sans code avec DeepStack et Node-RED",
    "projects.card8.desc": "Un article technique expliquant comment mettre en œuvre un processus d’automatisation par IA sans écrire de code, à l’aide de DeepStack et Node-RED.",

    "projects.card9.title": "Créer une balise Select dans une application web avec Flask et Python",
    "projects.card9.desc": "Un tutoriel expliquant comment intégrer une balise Select dans une application web développée avec Flask.",
    "tag.eventCameras": "Caméras événementielles", "tag.objectDetection": "Détection d'objets", "tag.neuromorphic": "Neuromorphique",
    "tag.timeSeries": "Séries temporelles", "tag.dataScience": "Science des données", "tag.deepLearning": "Apprentissage profond",
    "tag.computerVision": "Vision par ordinateur", "tag.predictiveModel": "Modèle prédictif", "tag.vision": "Vision",
    "tag.randomForest": "Forêt aléatoire", "tag.visualization": "Visualisation",
    "contact.label": "CONTACT",
    "contact.heading": "Construisons quelque chose de significatif grâce aux données et à la vision par ordinateur.",
    "contact.note": "Remplacez l'adresse e-mail ci-dessous par les coordonnées professionnelles définitives avant la mise en ligne.",
    "contact.cta": "Démarrer une conversation →",
    "contact.form.name": "Nom", "contact.form.email": "E-mail", "contact.form.message": "Message", "contact.form.submit": "Envoyer le message →",
    "contact.form.sending": "Envoi en cours…", "contact.form.sent": "Merci ! Votre message a bien été envoyé. Je vous répondrai rapidement.",
    "contact.form.error": "Désolée, le message n'a pas pu être envoyé. Réessayez dans un instant, ou contactez-moi sur LinkedIn.",
    "contact.form.invalid": "Merci d'indiquer votre nom, un e-mail valide et un message.",
    "hero.chip.speaker": "Intervenante · IEEE AICAS 2026", "hero.chip.viewCv": "Voir le CV", "hero.chip.downloadCv": "Télécharger le CV",
    "hero.chip.papers": "articles · 2025–26",
    "projects.kicker": "Une sélection de travaux. Faites défiler la pile.", "projects.writing": "Articles",
    "projects.link.github": "Voir sur GitHub", "projects.link.article": "Lire l'article",
    "projects.card2.kind": "Vision par ordinateur", "projects.card2.hook": "Santé publique, en temps réel",
    "projects.card3.kind": "Vision par ordinateur", "projects.card3.hook": "Fini les feuilles de présence",
    "projects.card4.kind": "Science des données", "projects.card4.hook": "Des données personnelles à un tarif",
    "footer.rights": "Memudu Sadia. Tous droits réservés"
  }
};
const langToggle = $("#langToggle");
// About greeting: each letter becomes a span so it can jump in a wave
function splitGreeting() {
  const g = document.querySelector(".about-greeting");
  if (!g) return;
  const text = g.textContent;
  g.setAttribute("aria-label", text);
  let i = 0;
  g.innerHTML = text.split(" ").map(w =>
    '<span class="gw" aria-hidden="true">' + [...w].map(c => '<span class="gl" style="--i:' + (i++) + '">' + c + "</span>").join("") + "</span>"
  ).join(" ");
}
function applyLang(lang) {
  $$("[data-i18n]").forEach(el => { const v = I18N[lang][el.dataset.i18n]; if (v !== undefined) el.innerHTML = v });
  $$("[data-i18n-placeholder]").forEach(el => { const v = I18N[lang][el.dataset.i18nPlaceholder]; if (v !== undefined) el.placeholder = v });
  document.documentElement.lang = lang;
  langToggle.classList.toggle("is-fr", lang === "fr");
  langToggle.setAttribute("aria-pressed", lang === "fr");
  localStorage.setItem("portfolioLang", lang);
  splitGreeting();
}
let currentLang = localStorage.getItem("portfolioLang") === "fr" ? "fr" : "en";
applyLang(currentLang);
langToggle.addEventListener("click", () => { currentLang = currentLang === "en" ? "fr" : "en"; applyLang(currentLang); track("lang_" + currentLang) });

/* Work experience: scroll-linked entrance. Each card's progress (0 → 1) follows its
   position in the viewport, so it slides in when scrolling down and back out when scrolling up. */
(() => {
  const items = [...document.querySelectorAll("#experienceTimeline .xp-item")];
  if (!items.length) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    items.forEach(el => {
      if (reduce.matches) { el.style.setProperty("--p", 1); return }
      const top = el.getBoundingClientRect().top;
      // starts just above the bottom edge and completes ~45% of a screen later, so the pop is visible
      const p = Math.min(1, Math.max(0, (vh * 0.95 - top) / (vh * 0.45)));
      el.style.setProperty("--p", p.toFixed(3));
    });
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update) } };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
})();


/* Contact: "Request my CV" pre-fills the form and moves focus to it */
(() => {
  const btn = document.getElementById("cvRequest"), msg = document.getElementById("cfMessage");
  if (!btn || !msg) return;
  btn.addEventListener("click", () => {
    msg.value = I18N[currentLang]["contact.cv.prefill"];
    const subject = document.querySelector('#contactForm input[name="_subject"]');
    if (subject) subject.value = "CV request from your portfolio";
    document.getElementById("contactForm").scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => document.getElementById("cfName").focus({ preventScroll: true }), 450);
  });
})();

/* Back-to-top button bounces once the visitor reaches the bottom of the page */
(() => {
  const btn = document.getElementById("backTop");
  if (!btn) return;
  let ticking = false;
  const check = () => {
    ticking = false;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
    btn.classList.toggle("at-bottom", atBottom);
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(check) } }, { passive: true });
  window.addEventListener("resize", check);
  check();
})();

/* skills: on phones / touch screens, tap a card to open it (one at a time) */
(() => {
  const mq = window.matchMedia("(max-width: 900px), (hover: none)");
  const cards = [...document.querySelectorAll("#skills .skill-card")];
  cards.forEach((card) => {
    card.addEventListener("click", () => {
      if (!mq.matches) return;
      const wasOpen = card.classList.contains("open");
      cards.forEach((c) => c.classList.remove("open"));
      if (!wasOpen) card.classList.add("open");
    });
  });
})();

/* project demo videos: load only when near the screen, play while visible */
(() => {
  const vids = document.querySelectorAll("video.lazy-video");
  if (!vids.length) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) {
        if (!v.src) v.src = v.dataset.src;
        if (!reduce) v.play().catch(() => {});
      } else if (v.src) {
        v.pause();
      }
    });
  }, { rootMargin: "200px 0px" });
  vids.forEach((v) => io.observe(v));
})();
