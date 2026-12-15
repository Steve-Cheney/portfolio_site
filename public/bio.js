(function () {
  "use strict";

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  var toTop = document.querySelector(".to-top");
  if (toTop) {
    var updateToTop = function () {
      toTop.classList.toggle("visible", window.scrollY > 500);
    };
    window.addEventListener("scroll", updateToTop, { passive: true });
    updateToTop();
    toTop.addEventListener("click", function (ev) {
      ev.preventDefault();
      window.scrollTo({ top: 0 });
      history.replaceState(null, "", location.pathname + location.search);
    });
  }

  // Wrap each nucleotide in a span so CSS can color it.
  document.querySelectorAll(".seq-dna").forEach(function (el) {
    var text = el.textContent;
    el.textContent = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if ("ATGC".indexOf(ch) !== -1) {
        var span = document.createElement("span");
        span.className = "nt-" + ch.toLowerCase();
        span.textContent = ch;
        el.appendChild(span);
      } else {
        el.appendChild(document.createTextNode(ch));
      }
    }
  });

  var svg = document.getElementById("helix");
  if (!svg) return;

  var NS = "http://www.w3.org/2000/svg";
  var W = 160;
  var H = 400;
  var CX = W / 2;
  var R = 52;
  var RUNGS = 20;
  var TURN = 0.55;
  var PAIRS = [["a", "t"], ["t", "a"], ["g", "c"], ["c", "g"]];
  var SEQ = "ATGTCTACTGAAGTTGAGTGTCATGAAAATGAGTATTAA";

  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  svg.setAttribute("width", W);
  svg.setAttribute("height", H);

  function el(name, cls) {
    var node = document.createElementNS(NS, name);
    if (cls) node.setAttribute("class", cls);
    svg.appendChild(node);
    return node;
  }

  var backA = el("path", "helix-backbone");
  var backB = el("path", "helix-backbone");
  var rungs = [];
  for (var i = 0; i < RUNGS; i++) {
    var pair = PAIRS["ATGC".indexOf(SEQ[i % SEQ.length])];
    rungs.push({
      left: el("line", "helix-rung nt-" + pair[0]),
      right: el("line", "helix-rung nt-" + pair[1]),
      dotA: el("circle", "helix-node"),
      dotB: el("circle", "helix-node")
    });
  }

  var spacing = H / RUNGS;

  function backbone(phase, offset) {
    var d = "";
    for (var y = 0; y <= H; y += 4) {
      var x = CX + R * Math.sin((y / spacing) * TURN + phase + offset);
      d += (y === 0 ? "M" : "L") + x.toFixed(1) + " " + y;
    }
    return d;
  }

  function draw(phase) {
    backA.setAttribute("d", backbone(phase, 0));
    backB.setAttribute("d", backbone(phase, Math.PI));
    for (var i = 0; i < RUNGS; i++) {
      var y = (i + 0.5) * spacing;
      var a = (y / spacing) * TURN + phase;
      var xA = CX + R * Math.sin(a);
      var xB = CX - R * Math.sin(a);
      var depth = (Math.cos(a) + 1) / 2;
      var r = rungs[i];
      r.left.setAttribute("x1", xA);
      r.left.setAttribute("x2", CX);
      r.right.setAttribute("x1", CX);
      r.right.setAttribute("x2", xB);
      [r.left, r.right].forEach(function (line) {
        line.setAttribute("y1", y);
        line.setAttribute("y2", y);
        line.setAttribute("opacity", 0.35 + 0.55 * depth);
      });
      r.dotA.setAttribute("cx", xA);
      r.dotA.setAttribute("cy", y);
      r.dotA.setAttribute("r", 2.5 + 2 * depth);
      r.dotB.setAttribute("cx", xB);
      r.dotB.setAttribute("cy", y);
      r.dotB.setAttribute("r", 2.5 + 2 * (1 - depth));
    }
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    draw(0);
    return;
  }

  var visible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }).observe(svg);
  }

  var start = performance.now();
  function frame(now) {
    if (visible) draw(((now - start) / 1000) * 0.9);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
