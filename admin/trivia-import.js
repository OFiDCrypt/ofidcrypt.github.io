// Reading questions that Madden pastes or picks as a file, for the trivia setup page. No page code here, so it can be tested alone
// (cloudflare/trivia-import.test.mjs). Window.TriviaImport.parse(text) returns { questions, skipped, error }.
//
// Accepted:
//   JSON   the bot's trivia/questions.json ({ questions: [...] }), an Export from the page ({ quizzes: [...] }), or a plain list
//   CSV    one question a line: question, right answer, wrong, wrong, wrong[, note]   or   statement, True|False[, note]
//          A field with a comma in it goes in "double quotes". A first line that starts with "question" is taken as a header.
(function (root) {
  'use strict';
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /** One CSV line into fields, honouring "quoted, fields" and "" inside them. */
  function fields(line) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(clean);
  }

  /** A question as the engine wants it: { q, choices (first right; 4, or True/False), note }, or null when it doesn't fit. */
  function toQuestion(q, choices, note) {
    q = clean(q); choices = (choices || []).map(clean).filter(Boolean); note = clean(note);
    if (!q) return null;
    if (choices.length === 1 && /^(true|false)$/i.test(choices[0])) {
      const right = /^true$/i.test(choices[0]) ? 'True' : 'False';
      return { q, choices: [right, right === 'True' ? 'False' : 'True'], note };
    }
    if (choices.length === 2 && choices.every(c => /^(true|false)$/i.test(c))) return { q, choices: choices.map(c => (/^true$/i.test(c) ? 'True' : 'False')), note };
    if (choices.length !== 4 || new Set(choices.map(c => c.toLowerCase())).size !== 4) return null;
    return { q, choices, note };
  }

  function parse(text) {
    text = String(text || '').trim();
    if (!text) return { questions: [], skipped: 0, error: 'Nothing to read.' };
    if (/^[[{]/.test(text)) {
      let data;
      try { data = JSON.parse(text); } catch (e) { return { questions: [], skipped: 0, error: 'That JSON has a mistake in it.' }; }
      const list = Array.isArray(data) ? data : data.questions || (data.quizzes || []).flatMap(z => z.questions || []);
      const qs = list.map(x => x && toQuestion(x.q || x.question, x.choices || x.answers, x.note));
      return { questions: qs.filter(Boolean), skipped: qs.filter(x => !x).length, error: null };
    }
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (/^question\b/i.test(lines[0] || '')) lines.shift();
    const qs = lines.map(l => {
      const f = fields(l);
      const tf = f.length >= 2 && /^(true|false)$/i.test(f[1]) && (f.length <= 3 || !f[3]);
      return tf ? toQuestion(f[0], [f[1]], f[2]) : toQuestion(f[0], f.slice(1, 5), f[5]);
    });
    return { questions: qs.filter(Boolean), skipped: qs.filter(x => !x).length, error: null };
  }

  root.TriviaImport = { parse, toQuestion, fields };
})(typeof window !== 'undefined' ? window : globalThis);
