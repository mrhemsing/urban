const sections = [
  ['Today & tasks', 'Your daily, weekly and monthly rhythm.'],
  ['Calendar', 'A sample work agenda. Google Calendar is not connected.'],
  ['Meetings & notes', 'Agendas, notes and follow-ups in one place.'],
  ['Projects & goals', 'Track current improvements and keep future goals in view.'],
  ['Staff directory', 'Individual profiles, training progress and manager notes.'],
  ['HR', 'Onboarding, reviews and leave follow-ups. Fictional examples only.'],
  ['Training & checklists', 'Team routines and individual retraining progress.'],
  ['Protocols & library', 'Find team procedures and reference documents.'],
  ['Financials', 'A sample overview for budgets, expenses and monthly reviews.']
];
const teams = ['CSR', 'Technicians', 'Vets', 'VA'];
const staff = [
  {id:'alex', name:'Alex Morgan', team:'CSR', role:'Client service representative'},
  {id:'sam', name:'Sam Taylor', team:'Technicians', role:'Veterinary technician'},
  {id:'jordan', name:'Dr Jordan Lee', team:'Vets', role:'Veterinarian'},
  {id:'casey', name:'Casey Parker', team:'VA', role:'Veterinary assistant'}
];
const protocols = [
  {title:'Client arrival & check-in', team:'CSR', owner:'CSR lead', steps:['Confirm the appointment and contact details.','Record the reason for the visit.','Notify the clinical team using the agreed handoff process.']},
  {title:'Clinical team handoff', team:'Technicians', owner:'Technician lead', steps:['Review the existing visit notes.','Confirm outstanding tasks with the responsible clinician.','Document the handoff and next responsible team member.']},
  {title:'Consultation documentation', team:'Vets', owner:'Medical lead', steps:['Review the clinic-approved documentation requirements.','Complete the visit record in the patient-record system.','Confirm follow-up responsibilities with the team.']},
  {title:'Room readiness checklist', team:'VA', owner:'VA lead', steps:['Review the approved room-readiness checklist.','Check supplies and report missing items.','Confirm the room is ready with the clinical team.']},
  {title:'Opening & closing routine', team:'All teams', owner:'Practice manager', steps:['Assign opening and closing responsibilities.','Use each team’s approved checklist.','Record unresolved issues for the next shift.']}
];
let active = 0;
let selectedStaff = null;
let protocolQuery = '';
const done = new Set();
const notes = new Map();
const content = document.querySelector('#content');
const team = document.querySelector('#team');
function element(tag, text, parent, className) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  parent.append(e);
  return e;
}
function card(title, wide = false) {
  const e = element('article', '', content, wide ? 'wide' : '');
  if (title) element('h2', title, e);
  return e;
}
function button(parent, label, handler, primary = false) {
  const b = element('button', label, parent, primary ? 'primary' : '');
  b.type = 'button';
  b.onclick = handler;
  return b;
}
function go(index, person = null) { active = index; selectedStaff = person; render(); document.querySelector('#heading').focus(); }
function filteredStaff() { return staff.filter(s => team.value === 'All teams' || s.team === team.value); }
function progress(parent, keys) {
  const p = element('progress', '', parent);
  p.max = keys.length;
  p.dataset.keys = JSON.stringify(keys);
  updateProgress(p);
}
function updateProgress(p) {
  p.value = JSON.parse(p.dataset.keys).filter(k => done.has(k)).length;
  p.setAttribute('aria-label', `${p.value} of ${p.max} steps complete`);
}
function check(parent, text, key) {
  const label = element('label', '', parent, 'row');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = done.has(key);
  label.append(input);
  element('span', text, label);
  input.onchange = () => {
    input.checked ? done.add(key) : done.delete(key);
    document.querySelectorAll('progress').forEach(updateProgress);
  };
}
function note(parent, key, label) {
  const l = element('label', label, parent);
  const area = element('textarea', '', l);
  area.placeholder = 'Try a fictional note. Do not enter confidential information.';
  area.value = notes.get(key) || '';
  area.maxLength = 4000;
  const status = element('p', '', parent, 'status');
  status.setAttribute('role', 'status');
  area.oninput = () => { notes.set(key, area.value); status.textContent = 'Kept in this preview only · resets on refresh'; };
}
function training(parent, person) {
  const steps = ['Review current workflow', 'Identify retraining needs', 'Practise updated checklist', 'Review progress at next check-in'];
  const keys = steps.map((_, n) => `${person.id}-training-${n}`);
  progress(parent, keys);
  steps.forEach((text, n) => check(parent, text, keys[n]));
}
function staffHeader(parent, person) {
  const box = element('div', '', parent, 'person');
  element('span', person.name.replace('Dr ', '').split(' ').map(s => s[0]).join(''), box, 'avatar');
  const text = element('div', '', box);
  element('h2', person.name, text);
  element('p', `${person.team} · ${person.role}`, text);
}
function render() {
  content.replaceChildren();
  document.querySelector('#heading').textContent = sections[active][0];
  document.querySelector('#description').textContent = sections[active][1];
  document.querySelectorAll('nav button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === active)));
  document.querySelector('#team-label').hidden = active === 3 || active === 8;
  const people = filteredStaff();
  if (active === 0) {
    const a = card('Your recurring rhythm');
    [['Daily', 'Review clinic priorities'], ['Weekly', 'Review team training progress'], ['Monthly', 'Review clinic goals']].forEach(([cadence, title]) => check(a, `${cadence} · ${title}`, cadence));
    element('p', 'Sample checklist only. Automatic recurrence is not enabled.', a, 'muted');
    const b = card('People to follow up with');
    people.forEach(s => check(b, `${s.name} · ${s.team} check-in`, `${s.id}-follow`));
    const c = card('Your whole workspace', true);
    element('p', 'Staff records and HR have their own sections. Keep protocols, training, financial reviews and long-term goals alongside your daily work.', c);
    const links = element('div', '', c, 'actions');
    button(links, 'View staff', () => go(4), true);
    button(links, 'Open HR', () => go(5));
    button(links, 'Browse protocols', () => go(7));
  }
  if (active === 1) {
    const a = card('Example work week', true);
    element('p', 'Illustrative agenda — these are not booked events.', a, 'muted');
    people.forEach((s) => {
      const row = element('div', '', a, 'row');
      element('span', `${['Mon', 'Tue', 'Wed', 'Thu'][staff.indexOf(s)]} · 10:00 — ${s.team} training check-in`, row);
      element('span', 'Sample', row, 'tag');
    });
    const b = card('Upcoming planning');
    element('p', 'Weekly: review project progress. Monthly: review clinic goals and financials.', b);
    element('p', 'Calendar connection will use your dedicated Urban account, not your personal or shared inbox account.', b, 'muted');
  }
  if (active === 2) {
    people.forEach(s => {
      const a = card(`${s.team} check-in`);
      element('span', 'Sample meeting · Not scheduled', a, 'tag');
      element('h3', 'Agenda', a);
      element('p', 'What is working? Where are handoffs getting stuck? What support is needed?', a);
      note(a, `${s.team}-meeting`, `Sample ${s.team} meeting notes`);
      check(a, 'Prepare training questions', `${s.team}-agenda`);
      check(a, 'Agree on one improvement for next week', `${s.team}-action`);
    });
    const a = card('General notes', true);
    note(a, 'general', 'Sample clinic planning note');
  }
  if (active === 3) {
    ['Staff retraining', 'Clinic workflow', 'Opening & closing checklists'].forEach((title, i) => {
      const a = card(title);
      element('span', 'Current project · Clinic-wide', a, 'tag');
      element('h3', 'Project steps', a);
      const keys = [0, 1, 2].map(n => `project-${i}-${n}`);
      progress(a, keys);
      ['Outline current process', 'Draft improvement checklist', 'Trial and review with team'].forEach((s, n) => check(a, s, keys[n]));
    });
    const a = card('Later goals');
    element('p', 'Build a consistent onboarding programme', a);
    element('p', 'Create a clinic-wide protocol review schedule', a);
    note(a, 'future', 'Sample future goal');
  }
  if (active === 4) {
    if (selectedStaff) {
      const s = staff.find(p => p.id === selectedStaff);
      const a = card('', true);
      button(a, 'Back to staff directory', () => go(4));
      staffHeader(a, s);
      element('span', 'Fictional staff profile', a, 'tag');
      element('p', 'Example status: active · Next review: not scheduled · Contact details: not added', a);
      const b = card('Individual training progress');
      training(b, s);
      const c = card('Manager notes & follow-ups');
      note(c, `${s.id}-manager`, `Sample manager notes for ${s.name}`);
      check(c, 'Arrange one-to-one check-in', `${s.id}-one-to-one`);
      check(c, 'Review development goals', `${s.id}-goals`);
      const d = card('HR overview');
      element('p', 'Onboarding: in progress · Leave: no sample request · Review: to be arranged', d);
      button(d, 'Open HR records', () => {team.value = s.team; go(5);});
    } else {
      people.forEach(s => {
        const a = card('');
        staffHeader(a, s);
        element('span', 'Fictional staff member', a, 'tag');
        element('h3', 'Training progress', a);
        progress(a, [0, 1, 2, 3].map(n => `${s.id}-training-${n}`));
        element('p', 'Profile includes manager notes, follow-ups, training and an HR overview.', a, 'muted');
        button(a, `View ${s.name}'s profile`, () => go(4, s.id), true);
      });
    }
  }
  if (active === 5) {
    const intro = card('People administration', true);
    element('p', 'A dedicated place for onboarding, performance reviews, leave tracking and document references. In the finished app these records must be behind private sign-in; this public preview has fictional examples only.', intro);
    people.forEach(s => {
      const a = card(`${s.name} · ${s.team}`);
      element('span', 'Sample HR record', a, 'tag');
      element('h3', 'Onboarding & reviews', a);
      ['Review role responsibilities', 'Confirm onboarding documents', 'Schedule performance review'].forEach((text, n) => check(a, text, `${s.id}-hr-${n}`));
      element('h3', 'Leave & documents', a);
      element('p', 'Leave: no sample requests. Document references: none attached.', a);
      note(a, `${s.id}-hr-note`, `Sample HR follow-up for ${s.name}`);
      button(a, 'View staff profile', () => go(4, s.id));
    });
  }
  if (active === 6) {
    people.forEach(s => {
      const a = card(`${s.team} · ${s.name}`);
      element('p', 'Individual progress — shared with this person’s staff profile.', a, 'muted');
      training(a, s);
      button(a, 'View staff profile', () => go(4, s.id));
    });
    const a = card('Clinic-wide checklist', true);
    ['Confirm team responsibilities', 'Review handoff process', 'Record unresolved issues for the next shift'].forEach((s, n) => check(a, s, `clinic-${n}`));
  }
  if (active === 7) {
    const search = card('Search the clinic library', true);
    const label = element('label', 'Find a protocol', search, 'search-label');
    label.htmlFor = 'protocol-search';
    const input = element('input', '', search, 'search');
    input.type = 'search'; input.id = 'protocol-search'; input.placeholder = 'Search check-in, handoff, closing…'; input.value = protocolQuery;
    const results = element('p', '', search, 'muted'); results.setAttribute('role', 'status');
    element('p', 'These are draft workflow examples, not approved clinical guidance. No documents are uploaded or connected.', search, 'muted');
    const entries = [];
    protocols.filter(p => team.value === 'All teams' || p.team === team.value || p.team === 'All teams').forEach(p => {
      const a = card(p.title);
      element('span', p.team, a, 'tag');
      element('p', `Owner: ${p.owner} · Status: draft example · Last reviewed: not reviewed`, a, 'muted');
      const details = element('details', '', a);
      element('summary', 'Read sample protocol', details);
      const list = element('ol', '', details);
      p.steps.forEach(step => element('li', step, list));
      check(a, 'Mark for review', `protocol-${p.title}`);
      entries.push({node:a, text:`${p.title} ${p.team} ${p.owner}`.toLowerCase()});
    });
    const filter = () => {
      const q = input.value.trim().toLowerCase(); protocolQuery = input.value;
      entries.forEach(e => {e.node.hidden = !e.text.includes(q);});
      const count = entries.filter(e => !e.node.hidden).length;
      results.textContent = count ? `${count} sample protocol${count === 1 ? '' : 's'}` : 'No matching protocols. Try another search or team.';
    };
    input.oninput = filter; filter();
  }
  if (active === 8) {
    const a = card('Monthly review', true);
    element('span', 'Illustrative figures — not clinic financial data', a, 'tag');
    element('p', 'A place to review budgets, expenses and your financial spreadsheets. No bank or Google Sheets connection is active.', a);
    [['Sample budget', '$5,000'], ['Sample expenses', '$3,200'], ['Sample remaining', '$1,800']].forEach(([label, amount]) => {
      const b = card(label); element('p', amount, b, 'metric'); element('small', 'Fictional planning example', b);
    });
    const b = card('Financial follow-ups');
    ['Review monthly expenses', 'Check budget against actuals', 'Prepare next month’s priorities'].forEach((s, n) => check(b, s, `financial-${n}`));
    const c = card('Spreadsheets & notes');
    element('p', 'Google Sheets links can be added in a later version.', c, 'muted');
    note(c, 'finance', 'Sample financial planning note');
  }
}
document.querySelector('#heading').tabIndex = -1;
sections.forEach(([title], i) => button(document.querySelector('nav'), title, () => go(i)));
team.onchange = () => {selectedStaff = null; render();};
render();
