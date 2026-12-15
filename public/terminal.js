(function () {
  "use strict";

  var USER = "Steve-Cheney";
  var API = "https://api.github.com";
  var MAX_CAT_BYTES = 64 * 1024;

  var root = document.getElementById("terminal");
  if (!root) return;
  var out = root.querySelector(".term-output");
  var input = root.querySelector(".term-input");
  var promptEl = root.querySelector(".term-prompt");
  var body = root.querySelector(".term-body");
  var titleEl = root.querySelector(".term-title");

  var cwd = [];
  var history = [];
  var historyIdx = 0;
  var busy = false;
  var cache = {};

  // ---------- output helpers ----------

  function line(parts, cls) {
    var div = document.createElement("div");
    div.className = "term-line" + (cls ? " " + cls : "");
    (Array.isArray(parts) ? parts : [parts]).forEach(function (p) {
      if (p instanceof Node) div.appendChild(p);
      else div.appendChild(document.createTextNode(p));
    });
    out.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return div;
  }

  function span(text, cls) {
    var s = document.createElement("span");
    s.className = cls;
    s.textContent = text;
    return s;
  }

  function link(text, href, cls) {
    var a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = text;
    if (cls) a.className = cls;
    return a;
  }

  function runLink(text, cmd, cls) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "term-run " + (cls || "");
    b.textContent = text;
    b.addEventListener("click", function () {
      if (!busy) execute(cmd);
    });
    return b;
  }

  function err(msg) {
    line(msg, "term-err");
  }

  function pathString(segs) {
    return "~" + (segs.length ? "/" + segs.join("/") : "");
  }

  function githubUrl(segs) {
    var url = "https://github.com/" + USER;
    if (!segs.length) return url;
    url += "/" + encodeURIComponent(segs[0]);
    if (segs.length > 1) url += "/tree/HEAD/" + segs.slice(1).map(encodeURIComponent).join("/");
    return url;
  }

  function renderPrompt() {
    promptEl.textContent = "";
    promptEl.appendChild(link("github@steve-cheney", "https://github.com/" + USER, "term-user"));
    promptEl.appendChild(document.createTextNode(":"));
    promptEl.appendChild(link(pathString(cwd), githubUrl(cwd), "term-path"));
    promptEl.appendChild(document.createTextNode("$ "));
    if (titleEl) {
      titleEl.textContent = "";
      titleEl.appendChild(link("github@steve-cheney", "https://github.com/" + USER));
      titleEl.appendChild(document.createTextNode(": "));
      titleEl.appendChild(link(pathString(cwd), githubUrl(cwd)));
    }
  }

  function echoCommand(cmd) {
    var clone = promptEl.cloneNode(true);
    clone.className = "term-prompt";
    line([clone, cmd]);
  }

  // ---------- GitHub data ----------

  function fetchJSON(url) {
    if (cache[url]) return cache[url];
    var p = fetch(url, { headers: { Accept: "application/vnd.github+json" } }).then(function (res) {
      if (res.status === 404) throw { code: "ENOENT" };
      if (res.status === 403 || res.status === 429) throw { code: "RATE" };
      if (!res.ok) throw { code: "HTTP", status: res.status };
      return res.json();
    });
    cache[url] = p;
    p.catch(function () { delete cache[url]; });
    return p;
  }

  function getRepos() {
    return fetchJSON(API + "/users/" + USER + "/repos?per_page=100&sort=pushed").then(function (repos) {
      return repos.filter(function (r) { return !r.private; });
    });
  }

  function findRepo(name) {
    return getRepos().then(function (repos) {
      var repo = repos.filter(function (r) { return r.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!repo) throw { code: "ENOENT" };
      return repo;
    });
  }

  // Resolves to { type: "dir", entries: [...] } or { type: "file", entry }.
  function stat(segs) {
    if (!segs.length) {
      return getRepos().then(function (repos) {
        return {
          type: "dir",
          entries: repos.map(function (r) {
            return { name: r.name, type: "dir", repo: r, html_url: r.html_url };
          })
        };
      });
    }
    return findRepo(segs[0]).then(function (repo) {
      segs[0] = repo.name;
      var path = segs.slice(1).map(encodeURIComponent).join("/");
      var url = API + "/repos/" + USER + "/" + encodeURIComponent(repo.name) + "/contents/" + path;
      return fetchJSON(url).then(function (data) {
        if (Array.isArray(data)) {
          data.sort(function (a, b) {
            if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
            return a.name.localeCompare(b.name);
          });
          return { type: "dir", entries: data, repo: repo };
        }
        return { type: "file", entry: data, repo: repo };
      });
    });
  }

  function resolve(arg) {
    var segs = cwd.slice();
    if (!arg) return segs;
    if (arg === "~" || arg === "/") return [];
    if (arg.indexOf("~/") === 0) {
      segs = [];
      arg = arg.slice(2);
    } else if (arg[0] === "/") {
      segs = [];
      arg = arg.slice(1);
    }
    arg.split("/").forEach(function (part) {
      if (!part || part === ".") return;
      if (part === "..") segs.pop();
      else segs.push(part);
    });
    return segs;
  }

  function explain(e, cmd, arg) {
    if (e && e.code === "ENOENT") err(cmd + ": " + arg + ": No such file or directory");
    else if (e && e.code === "RATE") {
      line([
        span("GitHub API rate limit reached. Browse the repos at ", "term-err"),
        link("github.com/" + USER, "https://github.com/" + USER),
        span(" instead.", "term-err")
      ]);
    } else err(cmd + ": failed to reach GitHub" + (e && e.status ? " (HTTP " + e.status + ")" : ""));
  }

  // ---------- commands ----------

  function pad(s, n) {
    s = String(s);
    while (s.length < n) s += " ";
    return s;
  }

  function cmdLs(args) {
    var long = args.some(function (a) { return /^-\w*l/.test(a); });
    var target = args.filter(function (a) { return a[0] !== "-"; })[0];
    var segs = resolve(target);
    return stat(segs).then(function (st) {
      if (st.type === "file") {
        line(st.entry.name);
        return;
      }
      if (!st.entries.length) return;
      var prefix = pathString(segs) + "/";
      if (long) {
        st.entries.forEach(function (e) {
          var name = e.type === "dir"
            ? runLink(e.name + "/", "cd " + prefix + e.name + " && ls", "term-dir")
            : span(e.name, "term-file");
          if (e.repo) {
            var r = e.repo;
            line([
              span("drwxr-xr-x  ", "term-dim"),
              span(pad("★" + r.stargazers_count, 5), "term-dim"),
              span(pad(r.language || "-", 18), "term-lang"),
              span(pad((r.pushed_at || "").slice(0, 10), 12), "term-dim"),
              name,
              r.description ? span("  " + r.description, "term-dim") : ""
            ]);
          } else {
            var size = e.type === "dir" ? "-" : e.size;
            line([
              span(e.type === "dir" ? "drwxr-xr-x  " : "-rw-r--r--  ", "term-dim"),
              span(pad(size, 9), "term-dim"),
              name
            ]);
          }
        });
        return;
      }
      var row = document.createElement("div");
      row.className = "term-line term-grid";
      st.entries.forEach(function (e) {
        row.appendChild(
          e.type === "dir"
            ? runLink(e.name + "/", "cd " + prefix + e.name + " && ls", "term-dir")
            : (e.size <= MAX_CAT_BYTES
                ? runLink(e.name, "cat " + prefix + e.name, "term-file")
                : span(e.name, "term-file"))
        );
      });
      out.appendChild(row);
      body.scrollTop = body.scrollHeight;
    }).catch(function (e) { explain(e, "ls", target || "."); });
  }

  function cmdCd(args) {
    var target = args[0];
    var segs = resolve(target || "~");
    if (!segs.length) {
      cwd = [];
      return Promise.resolve();
    }
    return stat(segs).then(function (st) {
      if (st.type !== "dir") {
        err("cd: " + target + ": Not a directory");
        return;
      }
      cwd = segs;
    }).catch(function (e) { explain(e, "cd", target); });
  }

  function cmdCat(args) {
    var target = args[0];
    if (!target) {
      err("cat: missing file operand");
      return Promise.resolve();
    }
    return stat(resolve(target)).then(function (st) {
      if (st.type === "dir") {
        err("cat: " + target + ": Is a directory");
        return;
      }
      var e = st.entry;
      if (e.size > MAX_CAT_BYTES || !e.download_url) {
        line(["cat: file too large to print here, ", link("view on GitHub", e.html_url)], "term-err");
        return;
      }
      return fetch(e.download_url).then(function (res) { return res.text(); }).then(function (text) {
        if (/[\x00-\x08\x0E-\x1F]/.test(text.slice(0, 1000))) {
          line(["cat: binary file, ", link("view on GitHub", e.html_url)], "term-err");
          return;
        }
        var pre = document.createElement("pre");
        pre.className = "term-line term-cat";
        pre.textContent = text.replace(/\n$/, "");
        out.appendChild(pre);
        body.scrollTop = body.scrollHeight;
      });
    }).catch(function (e) { explain(e, "cat", target); });
  }

  function cmdOpen(args) {
    var target = args[0];
    var segs = resolve(target);
    if (!segs.length) {
      window.open("https://github.com/" + USER, "_blank", "noopener");
      return Promise.resolve();
    }
    return stat(segs).then(function (st) {
      var url = st.type === "file"
        ? st.entry.html_url
        : segs.length === 1
          ? st.repo.html_url
          : st.repo.html_url + "/tree/" + st.repo.default_branch + "/" + segs.slice(1).join("/");
      line(["opening ", link(url, url)]);
      window.open(url, "_blank", "noopener");
    }).catch(function (e) { explain(e, "open", target || "."); });
  }

  function cmdHelp() {
    [
      ["ls [-l] [path]", "list repos, or files inside a repo"],
      ["cd <path>", "enter a repo or directory (.., ~ work too)"],
      ["cat <file>", "print a file (try README.md)"],
      ["open [path]", "open the current repo or path on GitHub"],
      ["pwd", "print working directory"],
      ["clear", "clear the screen"]
    ].forEach(function (row) {
      line([span(pad(row[0], 18), "term-dir"), span(row[1], "term-dim")]);
    });
    line(span("Tab completes names, ↑/↓ browse history. Click any name to open it.", "term-dim"));
    return Promise.resolve();
  }

  var COMMANDS = {
    ls: cmdLs,
    ll: function (args) { return cmdLs(["-l"].concat(args)); },
    cd: cmdCd,
    cat: cmdCat,
    open: cmdOpen,
    help: cmdHelp,
    pwd: function () { line("/home/steve" + (cwd.length ? "/" + cwd.join("/") : "")); return Promise.resolve(); },
    whoami: function () { line("steve"); return Promise.resolve(); },
    clear: function () { out.textContent = ""; return Promise.resolve(); },
    echo: function (args) { line(args.join(" ")); return Promise.resolve(); },
    sudo: function () { err("steve is not in the sudoers file. This incident will be reported."); return Promise.resolve(); }
  };

  function runOne(cmd) {
    var parts = cmd.trim().split(/\s+/);
    var name = parts.shift();
    if (!name) return Promise.resolve();
    var fn = COMMANDS[name];
    if (!fn) {
      err(name + ": command not found. Type 'help' for available commands.");
      return Promise.resolve();
    }
    return fn(parts);
  }

  function execute(cmd, silent) {
    if (!silent) echoCommand(cmd);
    if (cmd.trim()) {
      history.push(cmd);
      historyIdx = history.length;
    }
    busy = true;
    input.disabled = true;
    var chain = Promise.resolve();
    cmd.split("&&").forEach(function (c) {
      chain = chain.then(function () { return runOne(c); });
    });
    return chain.then(function () {
      busy = false;
      input.disabled = false;
      renderPrompt();
      input.focus({ preventScroll: true });
      body.scrollTop = body.scrollHeight;
    });
  }

  // ---------- tab completion ----------

  function complete() {
    var value = input.value;
    var m = value.match(/^(.*\s)?(\S*)$/);
    var before = m[1] || "";
    var token = m[2];
    if (!before.trim()) return;
    var slash = token.lastIndexOf("/");
    var dirPart = slash >= 0 ? token.slice(0, slash + 1) : "";
    var partial = slash >= 0 ? token.slice(slash + 1) : token;
    stat(resolve(dirPart || ".")).then(function (st) {
      if (st.type !== "dir") return;
      var matches = st.entries.filter(function (e) {
        return e.name.toLowerCase().indexOf(partial.toLowerCase()) === 0;
      });
      if (matches.length === 1) {
        var e = matches[0];
        input.value = before + dirPart + e.name + (e.type === "dir" ? "/" : "");
      } else if (matches.length > 1) {
        echoCommand(value);
        line(matches.map(function (e) { return e.name + (e.type === "dir" ? "/" : ""); }).join("  "), "term-dim");
      }
    }).catch(function () {});
  }

  // ---------- input ----------

  input.addEventListener("keydown", function (ev) {
    if (busy) return;
    if (ev.key === "Enter") {
      ev.preventDefault();
      var cmd = input.value;
      input.value = "";
      execute(cmd);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (historyIdx > 0) input.value = history[--historyIdx];
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      historyIdx = Math.min(history.length, historyIdx + 1);
      input.value = history[historyIdx] || "";
    } else if (ev.key === "Tab") {
      ev.preventDefault();
      complete();
    } else if (ev.key === "l" && ev.ctrlKey) {
      ev.preventDefault();
      out.textContent = "";
    }
  });

  body.addEventListener("click", function () {
    if (!window.getSelection().toString()) input.focus({ preventScroll: true });
  });

  renderPrompt();
  line(span("Browse my public GitHub repos. Type 'help' for commands, or click a name.", "term-dim"));

  var started = false;
  function start() {
    if (started) return;
    started = true;
    echoCommand("ls");
    execute("ls", true);
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        io.disconnect();
        start();
      }
    });
    io.observe(root);
  } else {
    start();
  }
})();
