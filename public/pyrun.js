(function () {
  "use strict";

  var root = document.getElementById("py-runner");
  if (!root) return;
  var codeEl = root.querySelector(".py-code code");
  var runBtn = root.querySelector(".py-run");
  var copyBtn = root.querySelector(".py-copy");
  var outWrap = root.querySelector(".py-output");
  var outEl = outWrap.querySelector("pre");
  var expected = root.querySelector(".py-expected").content.textContent.replace(/^\n|\n$/g, "");

  var source = codeEl.textContent;
  var running = false;

  // ---------- syntax highlighting ----------

  var TOKEN = new RegExp(
    [
      "(#[^\\n]*)",
      "(\"(?:[^\"\\\\\\n]|\\\\.)*\"|'(?:[^'\\\\\\n]|\\\\.)*')",
      "\\b(def|for|in|if|elif|else|return|break|continue|while|import|from|as|with|try|except|finally|raise|class|lambda|and|or|not|is|pass|None|True|False)\\b",
      "\\b(print|range|len|dict|zip|str|int|float|list|set|tuple|enumerate|sorted|sum|min|max|open|reversed)\\b(?=\\()",
      "\\b(\\d+(?:\\.\\d+)?)\\b",
      "((?<=def\\s)\\w+)"
    ].join("|"),
    "g"
  );
  var CLASSES = ["py-com", "py-str", "py-kw", "py-builtin", "py-num", "py-fn"];

  function span(text, cls) {
    var s = document.createElement("span");
    s.className = cls;
    s.textContent = text;
    return s;
  }

  function stringNode(text) {
    if (!/^(["'])[ATGC]+\1$/.test(text)) return span(text, "py-str");
    var s = span("", "py-str");
    s.appendChild(document.createTextNode(text[0]));
    for (var i = 1; i < text.length - 1; i++) {
      s.appendChild(span(text[i], "nt-" + text[i].toLowerCase()));
    }
    s.appendChild(document.createTextNode(text[text.length - 1]));
    return s;
  }

  function highlight(code) {
    var frag = document.createDocumentFragment();
    var last = 0;
    var m;
    while ((m = TOKEN.exec(code))) {
      if (m.index > last) frag.appendChild(document.createTextNode(code.slice(last, m.index)));
      for (var g = 1; g <= CLASSES.length; g++) {
        if (m[g] !== undefined) {
          frag.appendChild(g === 2 ? stringNode(m[g]) : span(m[g], CLASSES[g - 1]));
          break;
        }
      }
      last = TOKEN.lastIndex;
    }
    if (last < code.length) frag.appendChild(document.createTextNode(code.slice(last)));
    return frag;
  }

  codeEl.textContent = "";
  codeEl.appendChild(highlight(source));

  // ---------- fake run ----------

  function print(text, cls) {
    outEl.appendChild(cls ? span(text + "\n", cls) : document.createTextNode(text + "\n"));
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  runBtn.addEventListener("click", function () {
    if (running) return;
    running = true;
    runBtn.disabled = true;
    outWrap.hidden = false;
    outEl.textContent = "";
    print("$ python3 translate.py", "py-prompt");

    var lines = expected.split("\n");
    var chain = wait(450);
    lines.forEach(function (text) {
      chain = chain.then(function () {
        print(text);
        return wait(180);
      });
    });
    chain.then(function () {
      print("[Process exited with code 0]", "py-dim");
      running = false;
      runBtn.disabled = false;
    });
  });

  copyBtn.addEventListener("click", function () {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(source + "\n").then(function () {
      copyBtn.textContent = "copied!";
      setTimeout(function () { copyBtn.textContent = "copy"; }, 1500);
    });
  });
})();
