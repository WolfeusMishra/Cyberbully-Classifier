(function () {
  "use strict";
  const model = JSON.parse(document.getElementById("model-data").textContent);
  const predict = CyberModel.createPredictor(model);
  const byId = id => document.getElementById(id);
  const input = byId("input"), analyze = byId("analyze");
  const labels = {age:"Age", ethnicity:"Ethnicity", gender:"Gender", not_cyberbullying:"Not cyberbullying",
    other_cyberbullying:"Other cyberbullying", religion:"Religion"};
  const percent = n => (n * 100).toFixed(1) + "%";
  function resetResult() {
    byId("empty").hidden = false;
    for (const id of ["verdict","explanation","scores"]) byId(id).hidden = true;
    byId("details").open = false;
  }
  function updateInput() {
    byId("counter").textContent = input.value.length.toLocaleString("en-US") + " / 5,000";
    analyze.disabled = !input.value.trim();
    resetResult();
  }
  function analyzeText() {
    if (!input.value.trim()) return;
    const result = predict(input.value);
    byId("empty").hidden = true;
    byId("verdict").hidden = false;
    byId("explanation").hidden = false;
    if (result.insufficient) {
      byId("verdict").className = "verdict";
      byId("verdict").textContent = "Insufficient recognized text";
      byId("explanation").textContent = "The model could not find any known word features. Try a longer English message.";
      byId("scores").hidden = true;
      return;
    }
    byId("verdict").className = "verdict " + (result.flagged ? "flag" : "safe");
    byId("verdict").textContent = result.flagged ? "Potential cyberbullying" : "No strong cyberbullying signal";
    byId("explanation").textContent = result.flagged ? "The score meets the model's review threshold." : "The score is below the model's review threshold.";
    byId("scores").hidden = false;
    byId("score").textContent = percent(result.score);
    byId("score-fill").style.width = (result.score * 100) + "%";
    byId("meter").setAttribute("aria-valuenow", (result.score * 100).toFixed(1));
    byId("category").textContent = result.flagged ? "Highest-scoring bullying category · " + labels[result.category] : "Review threshold · " + percent(model.threshold);
    const terms = byId("terms"); terms.replaceChildren();
    for (const term of result.terms) {
      const li = document.createElement("li"); li.textContent = term.term; terms.append(li);
    }
    if (!result.terms.length) { const li = document.createElement("li"); li.textContent = "No positive term contributions"; terms.append(li); }
    const bars = byId("bars"); bars.replaceChildren();
    const order = model.labels.map((label, i) => ({label, p:result.probs[i]})).sort((a,b) => b.p-a.p);
    for (const item of order) {
      const row = document.createElement("div"); row.className = "barrow";
      const caption = document.createElement("div"); caption.className = "barlabel";
      const name = document.createElement("span"), value = document.createElement("span");
      name.textContent = labels[item.label]; value.textContent = percent(item.p);
      caption.append(name,value);
      const track = document.createElement("div"); track.className = "track";
      const fill = document.createElement("div"); fill.className = "fill"; fill.style.width = (item.p*100) + "%";
      track.append(fill); row.append(caption,track); bars.append(row);
    }
  }
  input.addEventListener("input", updateInput);
  input.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); analyzeText(); } });
  analyze.addEventListener("click", analyzeText);
  byId("clear").addEventListener("click", () => { input.value = ""; updateInput(); input.focus(); });
  for (const [id, example] of [["example-neutral","Thanks for sharing your ideas. I enjoyed reading them."],
    ["example-flagged","You are an idiot and nobody likes you."]]) {
    byId(id).addEventListener("click", () => { input.value = example; updateInput(); input.focus(); });
  }
  const test = model.report.test;
  byId("evaluation").textContent = "Held-out evaluation covered " + test.covered.toLocaleString("en-US") + " of " +
    test.total.toLocaleString("en-US") + " messages. On covered messages, six-class accuracy was " + percent(test.accuracy) +
    " and binary cyberbullying F1 was " + percent(test.f1) + ". These results may not generalize to new messages.";
  updateInput();
})();
