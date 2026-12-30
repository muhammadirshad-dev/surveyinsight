// SurveyInsight: group feedback comments into themes, hide obvious identifiers and flag comments to read first.
(function (root) {
  'use strict';

  // Reads CSV or tab-separated text, including quoted cells that contain commas or new lines.
  function parseCsv(text) {
    const source = text.replace(/^\ufeff/, '');
    const first = source.split(/\r?\n/, 1)[0];
    const count = (d) => first.split(d).length;
    const delimiter = count('\t') > 1 ? '\t' : count(';') > count(',') ? ';' : ',';
    const rows = [[]];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (source[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === delimiter) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && source[i + 1] === '\n') i++;
        rows[rows.length - 1].push(cell);
        cell = '';
        rows.push([]);
      } else cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows.filter((row) => row.some((value) => value.trim()));
  }

  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Hides things that commonly identify a person. It cannot catch everything.
  function redact(text, names = []) {
    let out = text
      .replace(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>().,;:!?]+/g, '[email]')
      .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
      .replace(/(^|\s)@[\p{L}\p{N}_.]{2,}/gu, '$1[handle]')
      .replace(/\+?\d(?:[\s().-]?\d){6,}/g, '[number]')
      .replace(/\b[A-Z]{1,4}[-/]?\d{4,}\b/gi, '[number]')
      .replace(/\b(Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Professor|Sir|Madam)\.?\s+\p{Lu}[\p{L}'’-]+/gu, '$1 [name]')
      .replace(/\b([Mm]y name is|[Ii] am called)\s+\p{Lu}[\p{L}'’-]+(\s+\p{Lu}[\p{L}'’-]+)?/gu, '$1 [name]');
    for (const name of names.map((n) => n.trim()).filter((n) => n.length > 1)) {
      out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'giu'), '[name]');
    }
    return out;
  }

  const EMPTY = /^(n\/?a|none|nil|nothing|no comments?|-+|\.+|x)?\.?$/i;

  // One comment per line. They are sorted, so their order cannot be matched back to the survey rows.
  function readComments(text, names = []) {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const kept = lines.filter((line) => !EMPTY.test(line));
    return { comments: kept.map((line) => redact(line, names)).sort((a, b) => a.localeCompare(b)), skipped: lines.length - kept.length };
  }

  const stem = (word) =>
    word.replace(/ies$/, 'y').replace(/(ss)es$/, '$1').replace(/([^s])s$/, '$1').replace(/(.{4,})(?:ing|ed)$/, '$1').replace(/(.{3,})e$/, '$1');
  const tokens = (text) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const key = (text) => ` ${tokens(text).map(stem).join(' ')} `;

  // One theme per line: "Workload and pace: workload, too fast, deadline".
  function parseThemes(text) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const [name, ...rest] = line.split(':');
        const words = rest.join(':').split(',').map((w) => w.trim()).filter((w) => tokens(w).length);
        return { name: name.trim(), words: words.length ? words : [name.trim()] };
      });
  }

  // A comment can belong to several themes. Unmatched comments are listed separately.
  function byKeywords(comments, themes) {
    const keys = comments.map(key);
    const groups = themes.map((theme) => {
      const found = keys.map((k) => theme.words.filter((w) => k.includes(key(w))));
      const members = comments.map((_, i) => i).filter((i) => found[i].length);
      members.sort((a, b) => found[b].length - found[a].length);
      return { name: theme.name, members, matched: [...new Set(found.flat())] };
    });
    const used = new Set(groups.flatMap((g) => g.members));
    const rest = comments.map((_, i) => i).filter((i) => !used.has(i));
    return { groups: groups.filter((g) => g.members.length).sort((a, b) => b.members.length - a.members.length), rest };
  }

  const STOP = new Set(
    ('a an the and or but of to in on for with is are was were be been am as at from that this these those it its i we you they he she ' +
      'my our your their me us them very too so not no more less some any all would could should can will have has had do does did ' +
      'there here what which when how why who also just really much many lot than then if because about into out up down over ' +
      'course module class classes lesson lessons student students good great nice bad like liked think thing things get got make made ' +
      'name number email link handle').split(' '),
  );
  const contentWords = (text) => tokens(text).filter((w) => w.length > 2 && !STOP.has(w));

  // Words that appear in at least two of these comments, most common first.
  function commonWords(comments, limit = 8) {
    const seen = new Map();
    for (const comment of comments) for (const w of new Set(contentWords(comment))) seen.set(w, (seen.get(w) || 0) + 1);
    return [...seen].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([w]) => w);
  }

  function cosine(a, b) {
    let dot = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
    }
    return dot / (Math.sqrt(aa * bb) || 1);
  }

  const mean = (vectors) => vectors[0].map((_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / vectors.length);

  // Groups comments whose embeddings are close. Comments with no close neighbour stay in "rest".
  function byMeaning(comments, vectors, threshold = 0.6) {
    const nearest = (vector, centres) => {
      const scores = centres.map((c) => cosine(vector, c));
      const best = scores.indexOf(Math.max(-1, ...scores));
      return best >= 0 && scores[best] >= threshold ? best : -1;
    };
    let clusters = [];
    vectors.forEach((vector, i) => {
      const at = nearest(vector, clusters.map((c) => c.centre));
      if (at < 0) clusters.push({ members: [i], centre: vector });
      else {
        clusters[at].members.push(i);
        clusters[at].centre = mean(clusters[at].members.map((m) => vectors[m]));
      }
    });
    // A second pass moves each comment to the group it is now closest to.
    const centres = clusters.map((c) => c.centre);
    const moved = centres.map(() => []);
    clusters.forEach((cluster, c) => {
      for (const i of cluster.members) {
        const at = nearest(vectors[i], centres);
        moved[at < 0 ? c : at].push(i);
      }
    });
    const groups = [];
    const rest = [];
    for (const members of moved) {
      if (members.length === 1) rest.push(members[0]);
      if (members.length < 2) continue;
      const centre = mean(members.map((i) => vectors[i]));
      // The most typical comments come first.
      members.sort((a, b) => cosine(vectors[b], centre) - cosine(vectors[a], centre));
      const words = commonWords(members.map((i) => comments[i]), 3);
      groups.push({ name: words.join(', ') || 'Unnamed group', members, matched: [] });
    }
    return { groups: groups.sort((a, b) => b.members.length - a.members.length), rest: rest.sort((a, b) => a - b) };
  }

  // Deliberately broad: a false alarm costs a minute, a missed comment can cost much more.
  const URGENT = [
    ['Possible self-harm or suicide risk', /suicid|self[- ]?harm|(kill|hurt|harm|cut)(ing)? myself|(want|wanted|wanting) to die|end (my|it all)\b|take my (own )?life|better off dead|no (reason|point) (to|in) (live|living)|(don'?t|do not) want to (live|be here|wake up|exist)|overdos/i],
    ['Possible threat or violence', /\b(kill|hurt|harm|stab|shoot) (him|her|them|someone|somebody|you|people)\b|\b(weapon|gun|knife|bomb)s?\b|\bthreat(s|en|ens|ened|ening)?\b|violen|\battack(s|ed|ing)?\b|\bbeat(s|en|ing)? (me|up)\b/i],
    ['Possible bullying, harassment or discrimination', /bull(y|ies|ied|ying)|harass|discriminat|\bracis|\bsexis|homophob|transphob|humiliat|belittl|insult|\bmocked\b|\bmocks me\b|picked on|makes? fun of|singled out|\bshout(s|ed|ing)? at\b/i],
    ['Possible abuse or sexual misconduct', /\babus|assault|molest|groom(ed|ing)\b|\bstalk|sexual|touch(es|ed|ing)? (me|us)\b|inappropriate/i],
    ['Possible safety hazard', /unsafe|\bdanger|hazard|electric shock|(exposed|live|loose) (wire|cable)|gas leak|broken glass|fire (exit|alarm|door)|\binjur|asbestos|\bmou?ld\b|ceiling.{0,30}(fall|fell|collaps)/i],
    ['Possible distress', /can'?t cope|cannot cope|can not cope|panic|anxi(ety|ous)|depress|hopeless|worthless|overwhelm|break(ing)? ?down|burn(t|ed)? ?out|\bcry(ing)?\b|\bcried\b|can'?t sleep|cannot sleep|\bafraid\b|\bscared\b|desperate|mental health|(so|very|extremely) stressed|giv(e|ing) up/i],
  ];

  function urgent(comment) {
    const text = comment.replace(/[’‘]/g, "'");
    return URGENT.flatMap(([category, pattern]) => {
      const match = text.match(pattern);
      return match ? [{ category, matched: match[0] }] : [];
    });
  }

  // Example quotes are hidden for small groups, and flagged comments are never used as examples.
  function quotes(group, comments, minimum, flagged, limit = 3) {
    if (group.members.length < minimum) return [];
    return group.members
      .filter((i) => !flagged.has(i))
      .slice(0, limit)
      .map((i) => (comments[i].length > 300 ? `${comments[i].slice(0, 300)}…` : comments[i]));
  }

  // Cells that could run as spreadsheet formulas are quoted as text.
  function toCsv(table) {
    const cell = (value) => {
      const text = String(value ?? '');
      return `"${(/^\s*[=+\-@]|^[\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
    };
    return table.map((line) => line.map(cell).join(',')).join('\r\n');
  }

  const api = { parseCsv, redact, readComments, parseThemes, byKeywords, byMeaning, commonWords, urgent, quotes, toCsv };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SurveyInsight = api;
})(this);
