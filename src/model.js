/* Shared by training and the offline browser application. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CyberModel = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function tokens(text) {
    const cleaned = String(text).slice(0, 5000).normalize("NFKC")
      .toLowerCase().replace(/’/g, "'")
      .replace(/https?:\/\/\S+|www\.\S+/gu, " ")
      .replace(/^\s*rt\s+/u, " ").replace(/@[\p{L}\p{N}_]+/gu, " ");
    return (cleaned.match(/[\p{L}\p{M}]+(?:'[\p{L}\p{M}]+)?/gu) || []).slice(0, 128);
  }

  function features(text) {
    const words = tokens(text);
    const counts = new Map();
    function add(term) { counts.set(term, (counts.get(term) || 0) + 1); }
    for (let i = 0; i < words.length; i++) {
      add("w:" + words[i]);
      if (i) add("b:" + words[i - 1] + " " + words[i]);
    }
    return counts;
  }

  function vectorize(text, index, idf) {
    const entries = [];
    let norm = 0;
    for (const [term, count] of features(text)) {
      const i = index.get(term);
      if (i === undefined) continue;
      const value = (1 + Math.log(count)) * idf[i];
      entries.push([i, value]);
      norm += value * value;
    }
    if (norm) {
      norm = Math.sqrt(norm);
      for (const entry of entries) entry[1] /= norm;
    }
    return entries;
  }

  function softmax(logits) {
    const max = Math.max(...logits);
    const exp = logits.map(x => Math.exp(x - max));
    const sum = exp.reduce((a, b) => a + b, 0);
    return exp.map(x => x / sum);
  }

  function probabilities(vector, weights, bias) {
    const logits = bias.slice();
    const k = logits.length;
    for (const [i, value] of vector) {
      const offset = i * k;
      for (let c = 0; c < k; c++) logits[c] += value * weights[offset + c];
    }
    return softmax(logits);
  }

  function createPredictor(model) {
    const index = new Map(model.terms.map((term, i) => [term, i]));
    const normal = model.labels.indexOf("not_cyberbullying");
    return function predict(text) {
      const vector = vectorize(text, index, model.idf);
      if (!vector.length) return { insufficient: true };
      const probs = probabilities(vector, model.weights, model.bias);
      const score = 1 - probs[normal];
      const flagged = score >= model.threshold;
      let category = -1;
      for (let c = 0; c < probs.length; c++) {
        if (c !== normal && (category < 0 || probs[c] > probs[category])) category = c;
      }
      const target = flagged ? category : normal;
      const rival = flagged ? normal : category;
      const terms = vector.map(([i, v]) => ({
        term: model.terms[i].slice(2),
        contribution: v * (model.weights[i * probs.length + target] -
                           model.weights[i * probs.length + rival])
      })).filter(x => x.contribution > 0)
        .sort((a, b) => b.contribution - a.contribution).slice(0, 5);
      return { insufficient: false, score, flagged, category: model.labels[category], probs, terms };
    };
  }

  return { tokens, features, vectorize, softmax, probabilities, createPredictor };
});
