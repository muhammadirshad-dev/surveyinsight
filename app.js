'use strict';

const $ = (id) => document.getElementById(id);
const STORE = 'surveyinsight-themes';

let comments = [];
let flags = []; // flags[i] is the list of reasons to read comment i first
let grouping = { groups: [], rest: [] };
let rows = []; // the survey file, kept only until a column is chosen
let version = 0; // changes whenever the input changes, so late model answers are ignored
let stopper = null;

const SAMPLE_THEMES = `Teaching and explanations: explain, explanation, teaching, lecture, lecturer, teacher, clear, unclear, confusing
Assessment and feedback: exam, test, quiz, assignment, marking, grade, feedback, rubric
Workload and pace: workload, too much, too fast, too slow, pace, deadline, time
Materials and resources: slides, notes, textbook, reading, resources, video, recording, handout
Labs and practical work: lab, laboratory, practical, experiment, placement
Facilities and environment: room, classroom, chairs, projector, noise, library, wifi, wi-fi, temperature
Online platform and technology: online, website, portal, platform, upload, login, software
Support and communication: support, help, email, reply, communication, office hours, available
Timetable and organisation: timetable, schedule, clash, organised, organized, cancelled`;

const EXAMPLE = `The explanations in lectures were very clear and the lecturer was patient.
Explanations were sometimes too fast to follow.
I liked how the teacher explained difficult ideas with examples.
Please upload the slides before the lecture.
The slides are useful but the recordings are hard to hear.
More reading materials and notes would help.
Feedback on assignment 1 came too late to help with assignment 2.
The marking rubric for the report was confusing.
We had three deadlines in one week, the workload is too much.
The pace was too fast in the second half.
The projector in room 4 often stops working.
The classroom is very noisy and the chairs are uncomfortable.
There is a loose cable near the door of the lab, someone could trip.
I have been feeling completely overwhelmed and I can't cope with everything.
My name is Sam, email sam@example.com, I never got a reply.
n/a`;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text; // never innerHTML: comments stay text
  if (className) node.className = className;
  return node;
}

function download(name, table) {
  const url = URL.createObjectURL(new Blob(['\ufeff', SurveyInsight.toCsv(table)], { type: 'text/csv' }));
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const flaggedSet = () => new Set(flags.flatMap((list, i) => (list.length ? [i] : [])));
const minimum = () => Math.max(1, Math.floor(Number($('minimum').value)) || 3);
const percent = (n) => Math.round((n / comments.length) * 100);

function renderUrgent() {
  const items = [...flaggedSet()].map((i) => {
    const li = element('li');
    li.append(element('p', flags[i].join('; '), 'reason'), element('blockquote', comments[i]));
    return li;
  });
  $('urgent').replaceChildren(...(items.length ? items : [element('li', 'Nothing was flagged. This does not mean there is nothing to act on.')]));
}

function unapprove() {
  $('approve').checked = false;
  $('download').disabled = $('print').disabled = true;
  document.body.classList.remove('approved');
}

function renderGroups() {
  const flagged = flaggedSet();
  unapprove(); // changed quotes need reading again
  $('groups').replaceChildren(...grouping.groups.map((group, g) => {
    const li = element('li');
    const label = element('label', `Theme ${g + 1} name`, 'screen-only');
    const name = element('input');
    name.type = 'text';
    name.value = group.name;
    const printed = element('h3', group.name, 'print-only');
    name.addEventListener('input', () => {
      group.name = printed.textContent = name.value;
      unapprove();
    });
    label.append(name);
    const meter = element('meter');
    meter.max = comments.length;
    meter.value = group.members.length;
    meter.setAttribute('aria-label', `${percent(group.members.length)}% of comments`);
    li.append(printed, label, element('p', `${group.members.length} comment(s), ${percent(group.members.length)}% of all`), meter);
    if (group.matched.length) li.append(element('p', `Matched words: ${group.matched.join(', ')}`, 'why screen-only'));
    const examples = SurveyInsight.quotes(group, comments, minimum(), flagged);
    if (examples.length) li.append(...examples.map((q) => element('blockquote', q, 'quote')));
    else li.append(element('p', group.members.length < minimum() ? 'Quotes hidden: too few comments.' : 'No example quote available.', 'why'));
    return li;
  }));

  const rest = grouping.rest.map((i) => comments[i]);
  const words = SurveyInsight.commonWords(rest);
  $('rest').textContent = rest.length
    ? `${rest.length} comment(s) are in no theme.${rest.length >= minimum() && words.length ? ` Common words in them: ${words.join(', ')}.` : ''} Read them under "Read all comments".`
    : 'Every comment is in at least one theme.';
}

function stale(message) {
  version += 1;
  if (stopper) stopper.abort();
  unapprove();
  $('report').hidden = true;
  $('status').textContent = message;
}

function run() {
  stale('');
  const read = SurveyInsight.readComments($('comments').value, $('names').value.split(','));
  comments = read.comments;
  if (!comments.length) {
    $('status').textContent = 'Add some comments first.';
    return;
  }
  flags = comments.map((c) => SurveyInsight.urgent(c).map((f) => `${f.category} (matched "${f.matched}")`));
  grouping = SurveyInsight.byKeywords(comments, SurveyInsight.parseThemes($('themes').value));
  $('report').hidden = false;
  $('status').textContent = 'Done. The report is below.';
  $('summary').textContent = `${comments.length} comments read, ${read.skipped} empty or "n/a" left out, ${flaggedSet().size} flagged to read first.`;
  $('method').textContent = 'Grouped by the words in your theme list. A comment can be in several themes, so percentages can add to more than 100.';
  $('all').replaceChildren(...comments.map((c) => element('li', c)));
  renderUrgent();
  renderGroups();
}

$('analyse').addEventListener('click', run);
$('example').addEventListener('click', () => {
  $('comments').value = EXAMPLE;
  run();
});

const changed = () => stale('Press "Find themes" to update.');

let saved = null;
try {
  saved = localStorage.getItem(STORE);
} catch { /* storage can be blocked; the sample themes are used */ }
$('themes').value = saved || SAMPLE_THEMES;
function remember() {
  try {
    localStorage.setItem(STORE, $('themes').value);
  } catch { /* the themes are then kept only while the page is open */ }
}
$('themes').addEventListener('input', () => {
  remember();
  changed();
});
$('reset').addEventListener('click', () => {
  if (!window.confirm('Replace your theme list with the sample?')) return;
  $('themes').value = SAMPLE_THEMES;
  remember();
  changed();
});
for (const id of ['comments', 'names', 'minimum']) $(id).addEventListener('input', changed);

$('csv-file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  $('columns').hidden = true;
  rows = [];
  if (!file) return;
  if (!/\.(csv|tsv|txt)$/i.test(file.name) || file.size > 5e6) {
    stale('Choose a .csv, .tsv or .txt file under 5 MB. Save spreadsheets as CSV first.');
    return;
  }
  const text = await file.text();
  if (/\.txt$/i.test(file.name) && !text.split(/\r?\n/, 1)[0].includes('\t')) {
    $('comments').value = text;
    changed();
    return;
  }
  rows = SurveyInsight.parseCsv(text);
  if (rows.length < 2) {
    stale('That file has no data rows. The first row should hold the column names.');
    return;
  }
  $('column').replaceChildren(...rows[0].map((name, i) => new Option(name.trim() || `Column ${i + 1}`, i)));
  // Start on the column with the longest text, which is usually the comments.
  const lengths = rows[0].map((_, i) => rows.slice(1).reduce((sum, row) => sum + (row[i] || '').length, 0));
  $('column').value = lengths.indexOf(Math.max(...lengths));
  $('columns').hidden = false;
  stale('Choose the comment column.');
});
$('use-column').addEventListener('click', () => {
  const at = Number($('column').value);
  $('comments').value = rows.slice(1).map((row) => (row[at] || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  rows = [];
  $('columns').hidden = true;
  stale('Comments loaded. The other columns were thrown away. Press "Find themes".');
});

$('approve').addEventListener('change', () => {
  $('download').disabled = $('print').disabled = !$('approve').checked;
  document.body.classList.toggle('approved', $('approve').checked);
});
$('download').addEventListener('click', () => {
  const flagged = flaggedSet();
  const table = grouping.groups.map((g) => [g.name, g.members.length, `${percent(g.members.length)}%`,
    ...SurveyInsight.quotes(g, comments, minimum(), flagged)]);
  download('feedback-themes.csv', [['Theme', 'Comments', 'Share', 'Example 1', 'Example 2', 'Example 3'], ...table,
    ['In no theme', grouping.rest.length, `${percent(grouping.rest.length)}%`], ['All comments', comments.length, '100%']]);
});
$('urgent-csv').addEventListener('click', () => {
  download('feedback-flagged-confidential.csv', [['Why flagged', 'Comment'], ...[...flaggedSet()].map((i) => [flags[i].join('; '), comments[i]])]);
});
$('print').addEventListener('click', () => window.print());

$('connect').addEventListener('click', async () => {
  $('ai-status').textContent = 'Looking for Ollama…';
  try {
    const models = await LocalAI.listModels();
    for (const id of ['embed-model', 'text-model']) {
      $(id).replaceChildren(...models.map((name) => new Option(name, name)));
      $(id).disabled = !models.length;
    }
    $('group').disabled = $('look').disabled = !models.length;
    const embedding = models.find((m) => /embed/i.test(m));
    const other = models.find((m) => !/embed/i.test(m));
    if (embedding) $('embed-model').value = embedding;
    if (other) $('text-model').value = other;
    $('ai-status').textContent = models.length ? `Found ${models.length} local model(s).` : 'Ollama is running but has no local model.';
  } catch {
    $('ai-status').textContent = 'Could not reach Ollama. Check that it is running and that this page is allowed to connect (see the README).';
  }
});

// Runs one model task with a Stop button, and ignores the answer if the input changed meanwhile.
async function withModel(working, failure, task) {
  const asked = version;
  stopper = new AbortController();
  const { signal } = stopper;
  $('group').disabled = $('look').disabled = true;
  $('stop').disabled = false;
  $('ai-status').textContent = working;
  try {
    const apply = await task(signal);
    if (asked === version && !signal.aborted) $('ai-status').textContent = apply();
    else $('ai-status').textContent = 'Stopped.';
  } catch {
    $('ai-status').textContent = signal.aborted ? 'Stopped.' : failure;
  }
  $('group').disabled = $('look').disabled = false;
  $('stop').disabled = true;
}

$('group').addEventListener('click', () => withModel('Comparing comments…', 'The request failed. Check that you chose an embedding model. A very long comment can also be too big for it.', async (signal) => {
  const vectors = await LocalAI.embed($('embed-model').value, comments, { signal });
  return () => {
    grouping = SurveyInsight.byMeaning(comments, vectors, Number($('threshold').value));
    // Words from only a few comments could identify someone, so small groups are not named from them.
    grouping.groups.forEach((g, n) => { if (g.members.length < minimum()) g.name = `Small group ${n + 1}`; });
    $('method').textContent = 'Grouped by meaning with a local model. Group names are just common words: rename them. Check that the quotes belong together.';
    renderGroups();
    const cut = comments.filter((c) => c.length > LocalAI.EMBED_LIMIT).length;
    return `Done: ${grouping.groups.length} group(s).${cut ? ` Only the first ${LocalAI.EMBED_LIMIT} characters of ${cut} long comment(s) were compared.` : ''}`;
  };
}));

$('look').addEventListener('click', () => withModel('Reading comments…', 'The request failed. Check that you chose a text model.', async (signal) => {
  const found = await LocalAI.secondLook($('text-model').value, comments, {
    signal,
    onProgress: (n, total) => ($('ai-status').textContent = `Reading part ${n} of ${total}…`),
  });
  return () => {
    let added = 0;
    for (const [i, reason] of found) {
      if (!flags[i].length) added += 1;
      flags[i] = [...flags[i].filter((f) => !f.startsWith('Local model:')), `Local model: ${reason}`];
    }
    renderUrgent();
    renderGroups();
    return `Done: ${added} more comment(s) flagged. It can still miss some.`;
  };
}));
$('stop').addEventListener('click', () => stopper && stopper.abort());
