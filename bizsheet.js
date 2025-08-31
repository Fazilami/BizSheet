/* =========================================================
   BizSheet – Voice-to-Excel + AI Chat (EN/Bn)
   Frontend-only. Storage via localStorage.
   Gemini API calls are client-side (paste your key in Settings).
   ========================================================= */

(() => {
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];

  const els = {
    tabs: $$(".tab"),
    panels: $$(".panel"),
    year: $("#year"),

    // language
    langSelect: $("#langSelect"),

    // settings
    openSettings: $("#openSettings"),
    settingsModal: $("#settingsModal"),
    closeSettings: $("#closeSettings"),
    saveSettings: $("#saveSettings"),
    apiKey: $("#apiKey"),
    modelName: $("#modelName"),

    // sheet builder
    rawInput: $("#rawInput"),
    micRaw: $("#micRaw"),
    genSheet: $("#genSheet"),
    previewTable: $("#previewTable"),
    previewWrap: $("#previewWrap"),
    fileName: $("#fileName"),
    micName: $("#micName"),
    downloadXlsx: $("#downloadXlsx"),
    saveSheet: $("#saveSheet"),

    // chat
    chatWindow: $("#chatWindow"),
    chatInput: $("#chatInput"),
    sendChat: $("#sendChat"),
    micChat: $("#micChat"),
    clearChat: $("#clearChat"),
    useStorageContext: $("#useStorageContext"),

    // storage
    storageList: $("#storageList"),
  };

  const i18n = {
    en: {
      settings: "Settings",
      getStarted: "Get started",
      tabSheet: "Sheet Builder",
      tabChat: "AI Chat",
      tabStorage: "Storage",
      sheetBuilderTitle: "Create a Business Analysis Sheet",
      sheetBuilderDesc: "Speak or paste raw business info (sales, costs, items, branches, dates). The AI will structure it into an Excel sheet you can preview, download, or save.",
      rawInfoLabel: "Raw info",
      voiceInput: "Voice input",
      generateSheet: "Generate Sheet",
      previewTitle: "Preview",
      download: "Download",
      save: "Save",
      chatTitle: "Ask the AI",
      chatDesc: "Ask questions about your saved sheets (performance, trends, recommendations). The bot remembers the last 10 messages and can use your stored data.",
      useStorageData: "Use Storage data",
      clearChat: "Clear",
      storageTitle: "Saved Sheets",
      storageDesc: "Your saved analysis sheets live here. Preview, download, or delete. The chat can reference these.",
      geminiKey: "Gemini API Key",
      modelName: "Model",
      privacyNote: "Your key is never sent anywhere except directly to Google’s API from your browser. It’s saved in your browser storage, not our servers.",
    },
    bn: {
      settings: "সেটিংস",
      getStarted: "শুরু করুন",
      tabSheet: "শিট বিল্ডার",
      tabChat: "এআই চ্যাট",
      tabStorage: "স্টোরেজ",
      sheetBuilderTitle: "বিজনেস অ্যানালাইসিস শিট তৈরি করুন",
      sheetBuilderDesc: "বিক্রি, খরচ, আইটেম, শাখা, তারিখ ইত্যাদির কাঁচা তথ্য বলুন বা লিখুন। এআই সেগুলোকে এক্সেল শিটে সাজিয়ে দেবে—প্রিভিউ, ডাউনলোড ও সেভ করতে পারবেন।",
      rawInfoLabel: "কাঁচা তথ্য",
      voiceInput: "ভয়েস ইনপুট",
      generateSheet: "শিট জেনারেট",
      previewTitle: "প্রিভিউ",
      download: "ডাউনলোড",
      save: "সেভ",
      chatTitle: "এআইকে প্রশ্ন করুন",
      chatDesc: "স্টোরেজে সেভ করা শিট থেকে পারফরম্যান্স, ট্রেন্ড, সুপারিশ ইত্যাদি জিজ্ঞেস করুন। বট সর্বশেষ ১০টি বার্তা মনে রাখে।",
      useStorageData: "স্টোরেজ ডেটা ব্যবহার",
      clearChat: "ক্লিয়ার",
      storageTitle: "সেভ করা শিট",
      storageDesc: "এখানেই আপনার সেভ করা অ্যানালাইসিস শিটগুলো থাকবে। প্রিভিউ, ডাউনলোড বা ডিলিট করতে পারবেন। চ্যাট এগুলো ব্যবহার করতে পারে।",
      geminiKey: "জেমিনি এপিআই কী",
      modelName: "মডেল",
      privacyNote: "আপনার কী কেবল আপনার ব্রাউজার থেকে গুগল এপিআইতে পাঠানো হয়। এটি আপনার ব্রাউজারেই সেভ থাকে, আমাদের সার্ভারে নয়।",
    }
  };

  // State & Storage keys
  const KS = {
    settings: "bizsheet.settings.v1",
    sheets: "bizsheet.sheets.v1",        // array of {id,name,ts,data:[[]]}
    chats:  "bizsheet.chatlog.v1",        // array of {role, content, ts}
    lang:   "bizsheet.lang.v1",
  };

  const state = {
    lang: localStorage.getItem(KS.lang) || "en",
    settings: loadJSON(KS.settings, { apiKey: "", model: "gemini-1.5-flash-latest" }),
    sheets: loadJSON(KS.sheets, []),
    chatlog: loadJSON(KS.chats, []), // full history, but we only send last 10
    preview: [], // 2D array for current sheet preview
  };

  // Initialize
  document.addEventListener("DOMContentLoaded", () => {
    els.year.textContent = new Date().getFullYear();
    setupTabs();
    setupLang();
    setupSettings();
    setupSpeech();
    wireSheetBuilder();
    wireChat();
    renderStorage();
  });

  /* ------------------ Utilities ------------------ */
  function loadJSON(key, fallback){
    try{ const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }catch{ return fallback; }
  }
  function saveJSON(key, v){ localStorage.setItem(key, JSON.stringify(v)); }
  function uid(){ return Math.random().toString(36).slice(2,10); }

  /* ------------------ Tabs ------------------ */
  function setupTabs(){
    els.tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        els.tabs.forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        const id = tab.getAttribute("aria-controls");
        els.panels.forEach(p => p.classList.remove("active"));
        $("#"+id).classList.add("active");
      });
    });
  }

  /* ------------------ Language ------------------ */
  function setupLang(){
    els.langSelect.value = state.lang;
    applyLang(state.lang);
    els.langSelect.addEventListener("change", e => {
      state.lang = e.target.value;
      localStorage.setItem(KS.lang, state.lang);
      applyLang(state.lang);
    });
  }
  function applyLang(lang){
    // Swap static labels
    $$("[data-i18n]").forEach(node => {
      const key = node.getAttribute("data-i18n");
      const dict = i18n[lang] || i18n.en;
      if (dict[key]) node.textContent = dict[key];
    });

    // Placeholder translations (basic)
    if(state.lang==="bn"){
      els.rawInput.placeholder = "যেমন: এই মাসে বিক্রি ১২০০০০; খরচ: ভাড়া ২০০০০, স্টাফ ৩৫০০০, ইউটিলিটি ৮০০০; শাখা: ঢাকা, চট্টগ্রাম;";
      els.chatInput.placeholder = "আপনার ব্যবসা সম্পর্কে যেকোনো প্রশ্ন করুন...";
      $("#fileName").placeholder = "My_Business_Analysis.xlsx";
    }else{
      els.rawInput.placeholder = "e.g., Sales 120000 this month; Expenses: rent 20000, staff 35000, utilities 8000; Branches: Dhaka, Chittagong;";
      els.chatInput.placeholder = "Ask anything about your business...";
      $("#fileName").placeholder = "My_Business_Analysis.xlsx";
    }
  }

  /* ------------------ Settings ------------------ */
  function setupSettings(){
    els.apiKey.value = state.settings.apiKey || "";
    els.modelName.value = state.settings.model || "gemini-1.5-flash-latest";

    els.openSettings.addEventListener("click", () => els.settingsModal.showModal());
    els.closeSettings.addEventListener("click", (e) => { e.preventDefault(); els.settingsModal.close(); });

    els.saveSettings.addEventListener("click", (e) => {
      e.preventDefault();
      state.settings.apiKey = els.apiKey.value.trim();
      state.settings.model = els.modelName.value;
      saveJSON(KS.settings, state.settings);
      els.settingsModal.close();
      toast("✅ Settings saved");
    });
  }

  /* ------------------ Speech (Web Speech API) ------------------ */
  let SpeechRec = null;
  function setupSpeech(){
    const w = window;
    SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition || null;
    if(!SpeechRec){
      [els.micRaw, els.micChat, els.micName].forEach(b => b && (b.disabled=true));
      return;
    }
    els.micRaw.addEventListener("click", () => captureTo(els.rawInput));
    els.micChat.addEventListener("click", () => captureTo(els.chatInput));
    els.micName.addEventListener("click", () => captureName(els.fileName));
  }
  function captureTo(target){
    const rec = new SpeechRec();
    rec.lang = state.lang === "bn" ? "bn-BD" : "en-US";
    rec.interimResults = false; rec.maxAlternatives = 1;
    buttonMicBusy(target === els.rawInput ? els.micRaw : els.micChat, true);
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      target.value = (target.value ? (target.value.trim() + " ") : "") + text;
    };
    rec.onerror = () => toast("🎤 Mic error");
    rec.onend = () => buttonMicBusy(target === els.rawInput ? els.micRaw : els.micChat, false);
    rec.start();
  }
  function captureName(target){
    const rec = new SpeechRec();
    rec.lang = state.lang === "bn" ? "bn-BD" : "en-US";
    buttonMicBusy(els.micName, true);
    rec.onresult = (e) => {
      let text = e.results[0][0].transcript.trim();
      if(!/\.xlsx$/i.test(text)) text += ".xlsx";
      target.value = text.replace(/\s+/g, "_");
    };
    rec.onerror = () => toast("🎤 Mic error");
    rec.onend = () => buttonMicBusy(els.micName, false);
    rec.start();
  }
  function buttonMicBusy(btn, busy){
    if(!btn) return;
    btn.disabled = busy;
    btn.textContent = busy ? "⏳" : "🎙️";
  }

  /* ------------------ Sheet Builder ------------------ */
  function wireSheetBuilder(){
    els.genSheet.addEventListener("click", async () => {
      const raw = els.rawInput.value.trim();
      if(!raw){ toast("✍️ Please provide some raw info"); return; }

      setBusy(els.genSheet, true);
      try{
        const rows = await generateSheetFromAI(raw);
        if(!Array.isArray(rows) || rows.length === 0) throw new Error("Empty rows");
        state.preview = rows;
        renderPreview(rows);
        els.downloadXlsx.disabled = false;
        els.saveSheet.disabled = false;
        toast("✅ Sheet generated");
      }catch(err){
        console.error(err);
        toast("⚠️ Could not generate via AI. Created a basic template.");
        // Fallback minimal structuring
        const rows = fallbackRows(raw);
        state.preview = rows;
        renderPreview(rows);
        els.downloadXlsx.disabled = false;
        els.saveSheet.disabled = true; // encourage retry with AI
      }finally{
        setBusy(els.genSheet, false);
      }
    });

    els.downloadXlsx.addEventListener("click", () => {
      const name = (els.fileName.value.trim() || "Business_Analysis.xlsx").replace(/\s+/g,"_");
      downloadXlsx(state.preview, name);
    });

    els.saveSheet.addEventListener("click", () => {
      if(!state.preview?.length){ toast("Nothing to save"); return; }
      const name = (els.fileName.value.trim() || `Sheet_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.xlsx`).replace(/\s+/g,"_");
      const rec = { id: uid(), name, ts: Date.now(), data: state.preview };
      state.sheets.unshift(rec);
      saveJSON(KS.sheets, state.sheets);
      renderStorage();
      toast("💾 Saved to Storage");
    });
  }

  function fallbackRows(raw){
    // Simple key:value parser
    const parts = raw.split(/;|\n/).map(s=>s.trim()).filter(Boolean);
    const rows = [["Category","Detail"]];
    for(const p of parts){
      const [k,...rest] = p.split(":");
      rows.push([k?.trim()||"Item", rest.join(":").trim()]);
    }
    return rows;
  }

  function renderPreview(rows){
    els.previewTable.innerHTML = "";
    if(!rows?.length) return;
    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");

    // header
    const hdr = document.createElement("tr");
    rows[0].forEach(h => {
      const th = document.createElement("th");
      th.textContent = h ?? "";
      hdr.appendChild(th);
    });
    thead.appendChild(hdr);

    // body
    rows.slice(1).forEach(r => {
      const tr = document.createElement("tr");
      r.forEach(c => {
        const td = document.createElement("td");
        td.textContent = (c===0 ? 0 : (c || ""));
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    els.previewTable.appendChild(thead);
    els.previewTable.appendChild(tbody);
  }

  function downloadXlsx(rows, filename){
    try{
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Analysis");
      XLSX.writeFile(wb, filename.endsWith(".xlsx")? filename : (filename + ".xlsx"));
    }catch(err){
      console.error(err);
      toast("⚠️ Download failed");
    }
  }

  /* ------------------ AI: Gemini Calls ------------------ */
  async function generateSheetFromAI(raw){
    const apiKey = state.settings.apiKey;
    const model = state.settings.model || "gemini-1.5-flash-latest";
    if(!apiKey) return mockSheet(raw);

    const prompt = [
      systemPromptForSheet(),
      `LANG=${state.lang}`,
      "RAW_INFO:",
      raw
    ].join("\n");

    const res = await callGeminiJSON(prompt, apiKey, model, {
      schema: {
        type: "object",
        properties: {
          headers: { type:"array", items:{type:"string"} },
          rows: { type:"array", items:{ type:"array", items:{} } }
        },
        required: ["headers","rows"]
      }
    });

    // Expect {headers: [...], rows: [[...],[...]]}
    const { headers, rows } = res;
    if(!headers || !rows) throw new Error("Invalid AI JSON");
    return [headers, ...rows];
  }

  function systemPromptForSheet(){
    return `
You are an analyst that converts raw SME/local-business notes (possibly English or Bangla) into a tabular business analysis.
Return a concise table with meaningful headers and rows. Include numeric columns where possible.
Try to produce: Date/Period, Item/Category, Quantity, Unit Price, Revenue, Cost, Gross Profit, Margin %, Branch/Location, Notes.
Only produce JSON that matches the provided schema, no extra text.
If data is missing, infer sensible defaults or leave blank.
`.trim();
  }

  async function callGeminiJSON(prompt, apiKey, model, { schema }={}){
    // Gemini JSON mode via function call (use responseMimeType if supported)
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        ...(schema ? { responseSchema: schema } : {})
      }
    };
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify(body)
    });
    if(!r.ok){
      const t = await r.text().catch(()=> "");
      throw new Error(`Gemini error ${r.status}: ${t}`);
    }
    const json = await r.json();
    // Extract JSON text
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    return JSON.parse(text);
  }

  function mockSheet(raw){
    // Offline/dev mode: produce a simple structured table
    const rows = fallbackRows(raw);
    // Upgrade to analysis-like columns
    const headers = ["Date/Period","Item/Category","Quantity","Unit Price","Revenue","Cost","Gross Profit","Margin %","Branch/Location","Notes"];
    const body = rows.slice(1).map(([k,v])=>{
      const qty = guessNumber(v);
      const price = qty ? 1 : "";
      const revenue = qty ? qty * (price||1) : "";
      return [todayPeriod(), k, qty||"", price||"", revenue||"", "", "", "", "", v];
    });
    return [headers, ...body];
  }

  function todayPeriod(){
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
  }
  function guessNumber(s){
    const m = String(s||"").match(/(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : 0;
  }

  /* ------------------ Storage ------------------ */
  function renderStorage(){
    const list = state.sheets;
    els.storageList.innerHTML = "";
    if(!list.length){
      els.storageList.innerHTML = `<div class="muted">No sheets saved yet.</div>`;
      return;
    }
    for(const it of list){
      const box = document.createElement("div");
      box.className = "storage-item";
      box.innerHTML = `
        <div class="row">
          <strong title="${it.name}">${truncate(it.name, 26)}</strong>
          <span class="badge">${new Date(it.ts).toLocaleString()}</span>
        </div>
        <div class="row">
          <button class="btn" data-act="preview">👁️ Preview</button>
          <button class="btn" data-act="download">⬇️ Download</button>
          <button class="btn" data-act="delete">🗑️ Delete</button>
        </div>
      `;
      box.querySelector('[data-act="preview"]').addEventListener("click", () => {
        // navigate to Sheet tab and show preview
        $(`#tabSheet`).click();
        state.preview = it.data;
        renderPreview(it.data);
        els.fileName.value = it.name;
        els.downloadXlsx.disabled = false;
        els.saveSheet.disabled = false;
        toast("👁️ Loaded preview");
      });
      box.querySelector('[data-act="download"]').addEventListener("click", () => {
        downloadXlsx(it.data, it.name);
      });
      box.querySelector('[data-act="delete"]').addEventListener("click", () => {
        if(confirm("Delete this sheet?")){
          state.sheets = state.sheets.filter(s => s.id !== it.id);
          saveJSON(KS.sheets, state.sheets);
          renderStorage();
          toast("🗑️ Deleted");
        }
      });
      els.storageList.appendChild(box);
    }
  }
  function truncate(s, n){ return s.length>n ? s.slice(0,n-1)+"…" : s; }

  /* ------------------ Chat ------------------ */
  function wireChat(){
    // Render existing chat
    state.chatlog.forEach(msg => appendChat(msg.role, msg.content));

    els.sendChat.addEventListener("click", sendPrompt);
    els.chatInput.addEventListener("keydown", e => {
      if(e.key==="Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); sendPrompt(); }
    });
    els.clearChat.addEventListener("click", () => {
      if(!state.chatlog.length) return;
      if(confirm("Clear chat history?")){
        state.chatlog = [];
        saveJSON(KS.chats, state.chatlog);
        els.chatWindow.innerHTML = "";
      }
    });
  }

  async function sendPrompt(){
    const q = els.chatInput.value.trim();
    if(!q) return;
    els.chatInput.value = "";
    const userMsg = { role:"user", content:q, ts:Date.now() };
    state.chatlog.push(userMsg);
    saveJSON(KS.chats, state.chatlog);
    appendChat("you", q);

    // Compose context from storage if toggled
    let contextText = "";
    if(els.useStorageContext.checked && state.sheets.length){
      contextText = buildContextFromSheets(state.sheets, 1200); // ~1200 tokens budget
    }

    // Only send last 10 messages as memory
    const last10 = state.chatlog.slice(-10);
    const apiKey = state.settings.apiKey;
    const model = state.settings.model || "gemini-1.5-flash-latest";
    const system = `
You are a helpful business analyst for local SMB owners. Use user's saved sheet snippets when provided under CONTEXT.
If a calculation is needed, show steps briefly.
Prefer the UI language: ${state.lang === "bn" ? "Bangla" : "English"}.
`.trim();

    const prompt = [
      system,
      contextText ? `CONTEXT:\n${contextText}` : "",
      "CONVERSATION (last 10 turns):",
      last10.map(m => `${m.role.toUpperCase()}: ${m.content}`).join("\n"),
      "USER QUESTION:",
      q
    ].filter(Boolean).join("\n\n");

    appendChat("bot", "⏳ Thinking...");
    const pending = els.chatWindow.lastElementChild;

    try{
      let answer = "";
      if(apiKey){
        const out = await callGeminiText(prompt, apiKey, model);
        answer = out;
      }else{
        answer = mockAnswer(q, contextText);
      }

      pending.querySelector(".bubble").textContent = answer;
      state.chatlog.push({ role:"assistant", content:answer, ts:Date.now() });
      saveJSON(KS.chats, state.chatlog);
      scrollChatBottom();
    }catch(err){
      console.error(err);
      pending.querySelector(".bubble").textContent = "⚠️ Error contacting AI.";
    }
  }

  async function callGeminiText(prompt, apiKey, model){
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4 }
    };
    const r = await fetch(url, {
      method:"POST",
      headers:{ "Content-Type":"application/json" },
      body: JSON.stringify(body)
    });
    if(!r.ok){
      const t = await r.text().catch(()=> "");
      throw new Error(`Gemini error ${r.status}: ${t}`);
    }
    const json = await r.json();
    const text = json?.candidates?.[0]?.content?.parts?.map(p=>p.text).join("") || "";
    return text.trim() || "(no response)";
  }

  function buildContextFromSheets(sheets, maxChars=3000){
    // Take the latest few sheets, sample top rows
    const chunks = [];
    for(const s of sheets.slice(0,6)){ // latest 6
      const rows = s.data;
      const header = rows[0] || [];
      const sample = rows.slice(1, Math.min(rows.length, 10)); // up to 9 rows
      const csv = [header, ...sample].map(r => r.map(cell => String(cell??"")).join(" | ")).join("\n");
      chunks.push(`SHEET: ${s.name}\n${csv}`);
      const joined = chunks.join("\n\n");
      if(joined.length >= maxChars) break;
    }
    return chunks.join("\n\n");
  }

  function mockAnswer(q, context){
    const prefix = state.lang==="bn" ? "ডেভ মোড" : "Dev mode";
    const hint = context ? (state.lang==="bn" ? "প্রসঙ্গ ডেটা ব্যবহার করে" : "using stored context") : "no stored context";
    return `${prefix}: (no API key) – ${hint}. Your question was: "${q}"`;
  }

  function appendChat(role, text){
    const row = document.createElement("div");
    row.className = `msg ${role==="you"?"you":"bot"}`;
    row.innerHTML = `<div class="bubble">${text}</div>`;
    els.chatWindow.appendChild(row);
    scrollChatBottom();
  }
  function scrollChatBottom(){ els.chatWindow.scrollTop = els.chatWindow.scrollHeight; }

  /* ------------------ UI helpers ------------------ */
  function setBusy(btn, busy){
    btn.disabled = busy;
    btn.dataset.busy = busy ? "1" : "0";
    if(busy){
      btn._old = btn.innerHTML;
      btn.innerHTML = "⏳";
    }else if(btn._old){
      btn.innerHTML = btn._old;
      delete btn._old;
    }
  }
  function toast(msg){
    // Tiny inline toast
    const t = document.createElement("div");
    t.textContent = msg;
    t.style.position="fixed"; t.style.bottom="18px"; t.style.left="50%"; t.style.transform="translateX(-50%)";
    t.style.background="rgba(20,30,45,.96)"; t.style.border="1px solid var(--border)"; t.style.padding="10px 14px"; t.style.borderRadius="12px";
    t.style.boxShadow="0 10px 30px rgba(0,0,0,.35)"; t.style.zIndex="9999";
    document.body.appendChild(t);
    setTimeout(()=> t.remove(), 2000);
  }

})();
