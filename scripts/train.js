#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const M = require("../src/model.js");

const SOURCE = "https://raw.githubusercontent.com/OnlineAnuragMishra/Projects/d8b0a0d2850583c2073deae4db57216d84982669/CYBERBULLY%20TWEET%20CLASSIFIER/cyberbullying_tweets.csv";
const LABELS = ["age", "ethnicity", "gender", "not_cyberbullying", "other_cyberbullying", "religion"];
const CONFIG = { seed: 42, maxFeatures: 12000, minDocumentFrequency: 5,
  epochs: 70, learningRate: 0.04, l2: 0.00004, trainFraction: 0.7, validationFraction: 0.15 };

function parseCSV(s) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") {
      row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function random(seed) {
  return function () {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function split(rows) {
  const groups = new Map();
  let invalid = 0, duplicates = 0, conflicts = 0;
  for (const [text, label] of rows) {
    const c = LABELS.indexOf((label || "").trim());
    const key = M.tokens(text || "").join(" ");
    if (c < 0 || !key) { invalid++; continue; }
    if (!groups.has(key)) groups.set(key, { text, c, conflict: false });
    else {
      duplicates++;
      if (groups.get(key).c !== c) groups.get(key).conflict = true;
    }
  }
  const byClass = LABELS.map(() => []);
  for (const item of groups.values()) {
    if (item.conflict) { conflicts++; continue; }
    byClass[item.c].push(item);
  }
  const train = [], validation = [], test = [], rand = random(CONFIG.seed);
  for (const group of byClass) {
    shuffle(group, rand);
    const a = Math.floor(group.length * CONFIG.trainFraction);
    const b = a + Math.floor(group.length * CONFIG.validationFraction);
    train.push(...group.slice(0, a)); validation.push(...group.slice(a, b)); test.push(...group.slice(b));
  }
  shuffle(train, rand); shuffle(validation, rand); shuffle(test, rand);
  return { train, validation, test, counts: { input: rows.length, invalid, duplicates, conflictingGroups: conflicts,
    train: train.length, validation: validation.length, test: test.length } };
}

function rounded(x) { return Math.round(x * 1000000) / 1000000; }

function trainModel(train) {
  const df = new Map();
  for (const row of train) {
    for (const term of M.features(row.text).keys()) df.set(term, (df.get(term) || 0) + 1);
  }
  const terms = [...df].filter(([, n]) => n >= CONFIG.minDocumentFrequency && n < train.length * 0.98)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, CONFIG.maxFeatures).map(([term]) => term);
  const idf = terms.map(t => rounded(Math.log((1 + train.length) / (1 + df.get(t))) + 1));
  const index = new Map(terms.map((t, i) => [t, i]));
  const rows = train.map(r => ({ c: r.c, x: M.vectorize(r.text, index, idf) }));
  const k = LABELS.length, size = terms.length * k;
  const weights = new Float64Array(size), bias = Array(k).fill(0);
  const m = new Float64Array(size + k), v = new Float64Array(size + k);
  for (let epoch = 1; epoch <= CONFIG.epochs; epoch++) {
    const grad = new Float64Array(size + k);
    for (const row of rows) {
      const p = M.probabilities(row.x, weights, bias);
      p[row.c] -= 1;
      for (let c = 0; c < k; c++) grad[size + c] += p[c];
      for (const [i, value] of row.x) {
        const offset = i * k;
        for (let c = 0; c < k; c++) grad[offset + c] += value * p[c];
      }
    }
    const b1 = 1 - Math.pow(0.9, epoch), b2 = 1 - Math.pow(0.999, epoch);
    for (let i = 0; i < size + k; i++) {
      const g = grad[i] / rows.length + (i < size ? CONFIG.l2 * weights[i] : 0);
      m[i] = 0.9 * m[i] + 0.1 * g;
      v[i] = 0.999 * v[i] + 0.001 * g * g;
      const step = CONFIG.learningRate * (m[i] / b1) / (Math.sqrt(v[i] / b2) + 1e-8);
      if (i < size) weights[i] -= step; else bias[i - size] -= step;
    }
  }
  return { format: 1, labels: LABELS, terms, idf, weights: Array.from(weights, rounded),
    bias: bias.map(rounded), threshold: 0.5 };
}

function predictions(rows, model) {
  const index = new Map(model.terms.map((t, i) => [t, i]));
  const normal = model.labels.indexOf("not_cyberbullying");
  return rows.map(r => {
    const x = M.vectorize(r.text, index, model.idf);
    const p = M.probabilities(x, model.weights, model.bias);
    return { actual: r.c, predicted: p.indexOf(Math.max(...p)), score: 1 - p[normal], covered: x.length > 0 };
  });
}

function metrics(rows, threshold) {
  const normal = LABELS.indexOf("not_cyberbullying");
  let tp = 0, fp = 0, tn = 0, fn = 0, correct = 0, covered = 0;
  const confusion = LABELS.map(() => LABELS.map(() => 0));
  for (const r of rows) {
    if (!r.covered) continue;
    covered++;
    confusion[r.actual][r.predicted]++;
    if (r.actual === r.predicted) correct++;
    const truth = r.actual !== normal, flag = r.score >= threshold;
    if (truth && flag) tp++; else if (!truth && flag) fp++;
    else if (truth) fn++; else tn++;
  }
  const ratio = (a, b) => b ? a / b : 0;
  const precision = ratio(tp, tp + fp), recall = ratio(tp, tp + fn);
  const f1 = ratio(2 * precision * recall, precision + recall);
  const negativeF1 = ratio(2 * tn, 2 * tn + fp + fn);
  const classF1 = confusion.map((row, i) => {
    const actual = row.reduce((a, b) => a + b, 0);
    const predicted = confusion.reduce((a, r) => a + r[i], 0);
    return ratio(2 * row[i], actual + predicted);
  });
  return { total: rows.length, covered, tp, fp, tn, fn, precision, recall, f1,
    macroBinaryF1: (f1 + negativeF1) / 2, accuracy: ratio(correct, covered),
    macroClassF1: classF1.reduce((a, b) => a + b, 0) / classF1.length };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
  const input = option("--data", null), out = option("--output", "model/model.json");
  const csv = input ? fs.readFileSync(input, "utf8") : await (async () => {
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error("Dataset download failed: " + res.status);
    return res.text();
  })();
  const parsed = parseCSV(csv.replace(/^\uFEFF/, ""));
  const header = parsed.shift();
  const ti = header.indexOf("tweet_text"), li = header.indexOf("cyberbullying_type");
  if (ti < 0 || li < 0) throw new Error("Required CSV columns are missing");
  const splitData = split(parsed.filter(r => r.length === header.length).map(r => [r[ti], r[li]]));
  const model = trainModel(splitData.train);
  const validation = predictions(splitData.validation, model);
  let best = -1;
  for (let i = 5; i <= 95; i++) {
    const score = metrics(validation, i / 100).macroBinaryF1;
    if (score > best) { best = score; model.threshold = i / 100; }
  }
  const report = { source: input ? "local CSV" : SOURCE, sourceSha256: crypto.createHash("sha256").update(csv).digest("hex"),
    config: CONFIG, counts: splitData.counts, threshold: model.threshold,
    validation: metrics(validation, model.threshold),
    test: metrics(predictions(splitData.test, model), model.threshold) };
  model.report = report;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(model) + "\n");
  fs.writeFileSync(path.join(path.dirname(out), "evaluation.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ terms: model.terms.length, threshold: model.threshold, counts: report.counts, test: report.test }, null, 2));
}

main().catch(e => { console.error(e.message); process.exitCode = 1; });
