(function () {
  "use strict";

  var engine = window.BayEngine;
  var store = window.BayStore;
  var state = store.load();
  var ui = { query: "", filter: "all", showReviewed: false, regenFor: "", armDelete: "" };
  var lastRoute = "";
  var toastTimer = 0;
  var lastFocus = null;

  var TITLES = {
    dashboard: "Dashboard",
    orders: "Repair orders",
    order: "Repair order",
    builder: "Inspection builder",
    approval: "Customer approval",
    winback: "Win-back",
    settings: "Settings"
  };

  function esc(value) { return engine.esc(value); }
  function money(value) { return engine.money(value); }

  function persist() { store.save(state); }

  function orderById(id) {
    for (var i = 0; i < state.orders.length; i += 1) {
      if (state.orders[i].id === id) return state.orders[i];
    }
    return null;
  }

  function lineById(order, id) {
    var lines = order && order.lines ? order.lines : [];
    for (var i = 0; i < lines.length; i += 1) {
      if (lines[i].id === id) return lines[i];
    }
    return null;
  }

  function route() {
    var hash = (location.hash || "").replace(/^#\/?/, "");
    var parts = hash.split("/").filter(Boolean);
    return { name: parts[0] || "dashboard", id: parts[1] || "" };
  }

  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 4600);
  }

  function copyText(text) {
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(area);
      return ok;
    }
    function done(ok) {
      toast(ok ? "Draft copied. Nothing was sent." : "Copy failed. Select the draft and copy it manually.");
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback()); });
    } else {
      done(fallback());
    }
  }

  function counts() {
    var awaiting = 0;
    var declined = 0;
    var due = 0;
    var now = Date.now();
    state.orders.forEach(function (order) {
      if (engine.deriveStatus(order) === "awaiting") awaiting += 1;
      (order.lines || []).forEach(function (line) {
        if (line.decision !== "declined") return;
        declined += 1;
        engine.FOLLOWUP_DAYS.forEach(function (day) {
          var when = engine.followupDue(line, day);
          var reviewed = line.followups && line.followups[String(day)];
          if (when && when.getTime() <= now && !reviewed) due += 1;
        });
      });
    });
    return { open: state.orders.length, awaiting: awaiting, declined: declined, due: due };
  }

  function badge(priority) {
    var meta = engine.priorityMeta(priority);
    return '<span class="prio prio-' + priority + '"><span class="prio-dot" aria-hidden="true"></span>' + esc(meta.word) + "</span>";
  }

  function statusPill(status) {
    return '<span class="status status-' + esc(status) + '">' + esc(engine.statusLabel(status)) + "</span>";
  }

  function miles(value) {
    var digits = String(value || "").replace(/[^\d]/g, "");
    if (!digits) return "Mileage not listed";
    return Number(digits).toLocaleString("en-US") + " mi";
  }

  function formatWhen(date) {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function dueLabel(date) {
    var now = new Date();
    var startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var startDue = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var days = Math.round((startDue - startToday) / 86400000);
    if (days < 0) return "Due " + Math.abs(days) + (Math.abs(days) === 1 ? " day ago" : " days ago");
    if (days === 0) return "Due today";
    if (days === 1) return "Due tomorrow";
    return "Due in " + days + " days";
  }

  function photoSvg(kind) {
    var open = '<svg viewBox="0 0 320 150" width="100%" height="150" aria-hidden="true" focusable="false">';
    var bg = '<rect width="320" height="150" fill="#efe6d8"/>';
    var body = "";
    if (kind === "pads") {
      body = '<rect x="28" y="28" width="120" height="94" rx="8" fill="#243140"/><rect x="42" y="42" width="92" height="66" rx="4" fill="#c4622d"/><rect x="176" y="46" width="112" height="10" rx="5" fill="#1b2430"/><rect x="176" y="68" width="78" height="10" rx="5" fill="#8e3f16"/>';
    } else if (kind === "rotor") {
      body = '<circle cx="110" cy="75" r="52" fill="#5c6774"/><circle cx="110" cy="75" r="18" fill="#efe6d8"/><circle cx="110" cy="36" r="6" fill="#1b2430"/><circle cx="148" cy="96" r="6" fill="#1b2430"/><circle cx="72" cy="96" r="6" fill="#1b2430"/><path d="M200 48h88M200 72h70M200 96h80" stroke="#8e3f16" stroke-width="8" stroke-linecap="round"/>';
    } else if (kind === "filter") {
      body = '<rect x="36" y="32" width="150" height="86" rx="10" fill="#f7f1e6" stroke="#1b2430" stroke-width="3"/><path d="M52 48h118M52 66h118M52 84h118M52 102h118" stroke="#c4622d" stroke-width="4"/>';
    } else if (kind === "tire") {
      body = '<circle cx="100" cy="75" r="54" fill="#1b2430"/><circle cx="100" cy="75" r="28" fill="#c9c3b8"/><circle cx="100" cy="75" r="8" fill="#1b2430"/><rect x="176" y="50" width="100" height="16" rx="8" fill="#8d2424"/><rect x="176" y="78" width="72" height="16" rx="8" fill="#1b2430"/>';
    } else if (kind === "battery") {
      body = '<rect x="40" y="48" width="150" height="70" rx="8" fill="#243140"/><rect x="58" y="36" width="16" height="14" fill="#c9c3b8"/><rect x="150" y="36" width="16" height="14" fill="#c4622d"/><rect x="214" y="48" width="18" height="70" rx="4" fill="#8d2424"/><rect x="236" y="48" width="18" height="48" rx="4" fill="#e0b08a"/><rect x="258" y="48" width="18" height="28" rx="4" fill="#d7eddf"/>';
    } else if (kind === "leak") {
      body = '<rect x="70" y="28" width="150" height="46" rx="8" fill="#243140"/><path d="M120 74c8 16 8 24 0 36-10-12-14-22-8-36z" fill="#1f6a64"/><path d="M168 78c10 18 6 30-2 40" fill="none" stroke="#1f6a64" stroke-width="6" stroke-linecap="round"/>';
    } else if (kind === "wipers") {
      body = '<path d="M30 110c70-70 180-70 260-8" fill="none" stroke="#9bb7d4" stroke-width="28" stroke-linecap="round"/><path d="M54 96c40-28 70-28 92 2" fill="none" stroke="#1b2430" stroke-width="6" stroke-linecap="round"/>';
    } else {
      return "";
    }
    return open + bg + body + "</svg>";
  }

  function photoFigure(kind) {
    var svg = photoSvg(kind);
    if (!svg) return "";
    return '<figure class="photo">' + svg + "<figcaption>Sample photo · not a real vehicle</figcaption></figure>";
  }

  function orderOptions(selected, includeNew) {
    var html = includeNew ? '<option value="">New repair order</option>' : '<option value="">Choose a repair order</option>';
    state.orders.forEach(function (order) {
      html += '<option value="' + esc(order.id) + '"' + (order.id === selected ? " selected" : "") + ">" +
        esc(order.id + " · " + order.customer.name + " · " + engine.vehicleLabel(order.vehicle)) + "</option>";
    });
    return html;
  }

  function quoteBox(order) {
    var totals = engine.quoteTotals(order, state.shop);
    return (
      '<section class="quote-box" data-quote-for="' + esc(order.id) + '" aria-live="polite">' +
      "<h2>Estimate</h2>" +
      '<p class="quote-line"><span>Parts</span><strong data-q="parts">' + money(totals.parts) + "</strong></p>" +
      '<p class="quote-line"><span>Labor at $' + esc(String(state.shop.laborRate)) + '/hr</span><strong data-q="labor">' + money(totals.labor) + "</strong></p>" +
      '<p class="quote-line"><span>Tax ' + esc(String(state.shop.taxRate)) + "%</span><strong data-q=\"tax\">" + money(totals.tax) + "</strong></p>" +
      '<p class="quote-total"><span>Customer total</span><strong data-q="total">' + money(totals.total) + "</strong></p>" +
      "<p>Declined lines and “Good” items are left off this total. " + totals.count + " line" + (totals.count === 1 ? "" : "s") + " on the quote.</p>" +
      "</section>"
    );
  }

  function refreshMoney() {
    document.querySelectorAll("[data-quote-for]").forEach(function (box) {
      var order = orderById(box.getAttribute("data-quote-for"));
      if (!order) return;
      var totals = engine.quoteTotals(order, state.shop);
      var map = { parts: totals.parts, labor: totals.labor, tax: totals.tax, total: totals.total };
      Object.keys(map).forEach(function (key) {
        var node = box.querySelector('[data-q="' + key + '"]');
        if (node) node.textContent = money(map[key]);
      });
      var laborLabel = box.querySelector("[data-q='labor']");
      if (laborLabel && laborLabel.previousSibling) {
        /* label is the span before strong; updated only on full render */
      }
    });
    state.orders.forEach(function (order) {
      (order.lines || []).forEach(function (line) {
        var amounts = engine.lineAmounts(line, state.shop);
        var labor = document.querySelector('[data-line-labor="' + line.id + '"]');
        var total = document.querySelector('[data-line-total="' + line.id + '"]');
        if (labor) labor.textContent = money(amounts.labor);
        if (total) total.textContent = line.priority === "green" ? "Off the estimate" : money(amounts.total);
      });
    });
    var preview = document.getElementById("tone-preview");
    if (preview) preview.textContent = toneSample();
    var rate = document.getElementById("rate-preview");
    if (rate) rate.textContent = ratePreview();
    var shopNodes = document.querySelectorAll("[data-shop-name]");
    for (var i = 0; i < shopNodes.length; i += 1) shopNodes[i].textContent = state.shop.name || "Your shop";
  }

  function ratePreview() {
    var rate = Number(state.shop.laborRate) || 0;
    var tax = Number(state.shop.taxRate) || 0;
    var sub = engine.round2(148 + engine.round2(1.2 * rate));
    var taxAmt = engine.round2(sub * tax / 100);
    return "Example at your settings: $148 in parts and 1.2 hours comes to " + money(sub) + " before tax. Tax at " + tax + "% adds " + money(taxAmt) + ". One labor hour is " + money(rate) + ".";
  }

  function toneSample() {
    var found = null;
    state.orders.some(function (order) {
      return (order.lines || []).some(function (line) {
        if (line.decision === "declined") {
          found = { order: order, line: line };
          return true;
        }
        return false;
      });
    });
    if (!found) {
      found = {
        order: { customer: { name: "Jordan Hale" }, vehicle: { year: "2018", make: "Honda", model: "CR-V" } },
        line: { title: "Left front brake pads", smsHook: "left front brake pads are worn to 3 mm (new is about 10 mm)" }
      };
    }
    return engine.draftMessage(state.shop, found.order, found.line, 7);
  }

  function viewDashboard() {
    var live = counts();
    var recent = state.orders.slice().sort(function (a, b) {
      return new Date(b.openedAt) - new Date(a.openedAt);
    }).slice(0, 5);
    var rows = recent.map(function (order) {
      var status = engine.deriveStatus(order);
      var totals = engine.quoteTotals(order, state.shop);
      return '<a class="ro-row" href="#/order/' + esc(order.id) + '">' +
        '<span class="id">' + esc(order.id) + "</span>" +
        "<span><strong>" + esc(order.customer.name) + "</strong><br><span class=\"muted\">" + esc(engine.vehicleLabel(order.vehicle)) + "</span></span>" +
        "<span>" + statusPill(status) + "</span>" +
        '<span class="money">' + (engine.billable(order.lines).length ? money(totals.total) : "Not priced") + "</span>" +
        "</a>";
    }).join("");
    return (
      '<div class="stack">' +
      '<p class="sample-banner"><strong>Sample data.</strong> Maple Street Auto is a fictional shop, and every customer here is fictional. The three headline figures are sample numbers for a made-up month. They do not change when you approve or decline lines. The counts under them are live in this browser.</p>' +
      (store.isMemoryOnly() ? '<p class="warn">This browser blocked local storage. The desk will work until you close the tab, then the sample shop loads again.</p>' : "") +
      '<section class="kpi-grid" aria-label="Sample month figures">' +
      kpi("64%", "Approval rate", "Sample · fictional month", "Approved dollars divided by recommended dollars, invented for this demo.") +
      kpi("$486", "Average repair order", "Sample · fictional month", "A made-up average ticket. Not calculated from the repair orders below.") +
      kpi("$1,240", "Recovered revenue", "Sample · fictional month", "A made-up total for declined work that a follow-up brought back.") +
      "</section>" +
      '<section class="live-grid" aria-label="Live demo counts">' +
      liveLink("#/orders", String(live.open), "Repair orders", "In this demo") +
      liveLink("#/orders", String(live.awaiting), "Awaiting customer", "In this demo") +
      liveLink("#/winback", String(live.declined), "Declined lines", "In this demo") +
      liveLink("#/winback", String(live.due), "Drafts due", "In this demo") +
      "</section>" +
      '<section class="card"><h2>Try the desk</h2><p class="muted">Three clicks tell the whole story. Jordan Hale’s CR-V is waiting on a decision.</p><div class="row-actions">' +
      '<a class="btn btn-primary" href="#/approval/RO-1842">Approve Jordan’s inspection</a>' +
      '<a class="btn btn-secondary" href="#/builder/RO-1850">Generate Morgan’s notes</a>' +
      '<a class="btn btn-secondary" href="#/winback">Open the win-back board</a>' +
      "</div></section>" +
      '<section><h2>Recent repair orders</h2><div class="ro-list">' + rows + "</div></section>" +
      "</div>"
    );
  }

  function kpi(value, label, tag, detail) {
    return '<article class="card kpi-card"><p class="tag">' + esc(tag) + "</p><p class=\"kpi-value\">" + esc(value) + "</p><h2>" + esc(label) + "</h2><p class=\"muted\">" + esc(detail) + "</p></article>";
  }

  function liveLink(href, value, label, tag) {
    return '<a class="live-card" href="' + href + '"><span class="tag">' + esc(tag) + "</span><strong>" + esc(value) + "</strong><span>" + esc(label) + "</span></a>";
  }

  function viewOrders() {
    var rows = state.orders.slice().sort(function (a, b) {
      return new Date(b.openedAt) - new Date(a.openedAt);
    }).map(function (order) {
      var status = engine.deriveStatus(order);
      var totals = engine.quoteTotals(order, state.shop);
      var hay = (order.id + " " + order.customer.name + " " + engine.vehicleLabel(order.vehicle) + " " + (order.vehicle.plate || "")).toLowerCase();
      return '<a class="ro-row" href="#/order/' + esc(order.id) + '" data-ro-row data-status="' + esc(status) + '" data-hay="' + esc(hay) + '">' +
        '<span class="id">' + esc(order.id) + (order.sample === false ? "" : " · sample") + "</span>" +
        "<span><strong>" + esc(order.customer.name) + "</strong><br><span class=\"muted\">" + esc(order.customer.phone || "") + "</span></span>" +
        "<span>" + esc(engine.vehicleLabel(order.vehicle)) + "<br><span class=\"muted\">" + esc(miles(order.vehicle.mileage)) + "</span></span>" +
        "<span>" + statusPill(status) + "</span>" +
        '<span class="money">' + (engine.billable(order.lines).length ? money(totals.total) : "Not priced") + "</span></a>";
    }).join("");
    var filters = ["all", "draft", "awaiting", "partial", "approved", "declined", "all-clear"].map(function (key) {
      var label = key === "all" ? "All" : engine.statusLabel(key);
      return '<button class="btn btn-secondary btn-small" type="button" data-action="filter" data-filter="' + key + '" aria-pressed="' + (ui.filter === key ? "true" : "false") + '">' + esc(label) + "</button>";
    }).join("");
    return (
      '<div class="stack">' +
      '<div class="row-actions" style="justify-content:space-between"><p class="muted" style="margin:0">Fictional customers. Status follows approve and decline choices in this browser.</p><a class="btn btn-primary" href="#/builder/new">New repair order</a></div>' +
      '<label class="field" for="ro-search">Search<input class="search" id="ro-search" type="search" placeholder="Name, vehicle, or RO number" aria-label="Search repair orders"></label>' +
      '<div class="filters" role="group" aria-label="Filter by status">' + filters + "</div>" +
      '<div class="ro-list">' + rows + "</div>" +
      '<p id="ro-empty" class="card" hidden>No repair orders match that filter.</p>' +
      "</div>"
    );
  }

  function viewOrder(id) {
    var order = orderById(id);
    if (!order) return missing();
    var status = engine.deriveStatus(order);
    var lines = (order.lines || []).map(function (line) {
      var amounts = engine.lineAmounts(line, state.shop);
      var decision = line.priority === "green" ? "No decision · off the estimate" : (line.decision ? engine.statusLabel(line.decision === "approved" ? "approved" : "declined") : "Waiting on the customer");
      return '<article class="card"><div class="line-top">' + badge(line.priority) + "<span>" + esc(decision) + "</span></div><h3>" + esc(line.title) + "</h3><p>" + esc(line.customerText) + "</p>" + photoFigure(line.photo) + '<p class="line-money"><span>Parts ' + money(line.priority === "green" ? 0 : line.parts) + "</span><span>Labor " + money(amounts.labor) + '</span><strong>' + (line.priority === "green" ? "Off the estimate" : money(amounts.total)) + "</strong></p></article>";
    }).join("");
    var armed = ui.armDelete === order.id;
    return (
      '<div class="stack">' +
      '<p><a href="#/orders">All repair orders</a></p>' +
      '<header class="card"><p class="muted">' + (order.sample === false ? "Created in this browser" : "Sample repair order") + "</p><h2>" + esc(order.id) + " · " + esc(order.customer.name) + "</h2><p>" + statusPill(status) + "</p>" +
      '<dl class="dl"><dt>Vehicle</dt><dd>' + esc(engine.vehicleLabel(order.vehicle)) + " · " + esc(miles(order.vehicle.mileage)) + "</dd>" +
      "<dt>Plate</dt><dd>" + esc(order.vehicle.plate || "Not listed") + "</dd>" +
      "<dt>Phone</dt><dd>" + esc(order.customer.phone || "Not listed") + "</dd>" +
      "<dt>Advisor</dt><dd>" + esc(order.advisor || state.shop.advisor) + "</dd>" +
      "<dt>Tech</dt><dd>" + esc(order.tech || "Alex Kim") + "</dd></dl>" +
      '<div class="row-actions"><a class="btn btn-primary" href="#/builder/' + esc(order.id) + '">Edit inspection</a><a class="btn btn-secondary" href="#/approval/' + esc(order.id) + '">Customer approval</a>' +
      '<button class="btn btn-ghost" type="button" data-action="' + (armed ? "delete-order" : "delete-arm") + '" data-order="' + esc(order.id) + '">' + (armed ? "Confirm delete" : "Delete repair order") + "</button></div></header>" +
      "<section><h2>Technician notes</h2><pre class=\"notes\">" + esc(order.techNotes || "No notes yet.") + "</pre></section>" +
      "<section class=\"stack\"><h2>Lines</h2>" + (lines || '<p class="card">No inspection yet. Generate one from the notes.</p>') + "</section>" +
      quoteBox(order) +
      "</div>"
    );
  }

  function editorLine(order, line) {
    var amounts = engine.lineAmounts(line, state.shop);
    var photos = [["", "No photo"], ["pads", "Sample · brake pads"], ["rotor", "Sample · rotor"], ["filter", "Sample · filter"], ["tire", "Sample · tire"], ["battery", "Sample · battery"], ["leak", "Sample · oil leak"], ["wipers", "Sample · wipers"]];
    var photoOptions = photos.map(function (pair) {
      return '<option value="' + pair[0] + '"' + ((line.photo || "") === pair[0] ? " selected" : "") + ">" + esc(pair[1]) + "</option>";
    }).join("");
    return (
      '<article class="card line-card">' +
      '<div class="line-top">' + badge(line.priority) + '<span class="muted">' + esc(line.system) + "</span></div>" +
      '<label class="field wide">Title<input data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="title" value="' + esc(line.title) + '"></label>' +
      '<label class="field wide">What the customer reads<textarea data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="customerText">' + esc(line.customerText) + "</textarea></label>" +
      '<div class="fields">' +
      '<label class="field">Priority<select data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="priority">' +
      '<option value="red"' + (line.priority === "red" ? " selected" : "") + ">Now</option>" +
      '<option value="yellow"' + (line.priority === "yellow" ? " selected" : "") + ">Soon</option>" +
      '<option value="green"' + (line.priority === "green" ? " selected" : "") + ">Good</option></select></label>" +
      '<label class="field">Sample photo<select data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="photo">' + photoOptions + "</select></label>" +
      '<label class="field">Parts $<input type="number" min="0" step="1" inputmode="decimal" data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="parts" value="' + esc(line.parts) + '"></label>' +
      '<label class="field">Labor hours<input type="number" min="0" step="0.1" inputmode="decimal" data-bind="line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-key="laborHours" value="' + esc(line.laborHours) + '"></label>' +
      "</div>" +
      photoFigure(line.photo) +
      '<p class="line-money"><span>Labor <strong data-line-labor="' + esc(line.id) + '">' + money(amounts.labor) + "</strong></span><span>Line <strong data-line-total=\"" + esc(line.id) + "\">" + (line.priority === "green" ? "Off the estimate" : money(amounts.total)) + "</strong></span></p>" +
      (line.priority === "green" ? '<p class="muted">Good items stay on the inspection and off the estimate.</p>' : "") +
      '<button class="btn btn-ghost btn-small" type="button" data-action="remove-line" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '">Remove line</button>' +
      "</article>"
    );
  }

  function viewBuilder(id) {
    if (!id || id === "new") return newOrderForm();
    var order = orderById(id);
    if (!order) return missing();
    var warn = ui.regenFor === order.id
      ? '<div class="warn"><p><strong>Replace the current lines?</strong> Generating again clears approve and decline choices on this repair order.</p><div class="row-actions"><button class="btn btn-danger btn-small" type="button" data-action="generate-force" data-order="' + esc(order.id) + '">Replace lines</button><button class="btn btn-secondary btn-small" type="button" data-action="generate-cancel">Keep current lines</button></div></div>'
      : "";
    var lines = (order.lines || []).map(function (line) { return editorLine(order, line); }).join("");
    return (
      '<div class="stack">' +
      '<label class="field" for="jump-builder">Open a repair order<select id="jump-builder" data-jump="builder">' + orderOptions(order.id, true) + "</select></label>" +
      '<div class="builder">' +
      "<div class=\"stack\">" +
      '<section class="card stack"><p class="muted">' + (order.sample === false ? "Created in this browser" : "Sample repair order") + " · " + statusPill(engine.deriveStatus(order)) + "</p><h2>" + esc(order.id) + "</h2>" +
      '<div class="fields">' +
      field("Customer", "customer", "name", order.id, order.customer.name) +
      field("Phone", "customer", "phone", order.id, order.customer.phone) +
      field("Year", "vehicle", "year", order.id, order.vehicle.year) +
      field("Make", "vehicle", "make", order.id, order.vehicle.make) +
      field("Model", "vehicle", "model", order.id, order.vehicle.model) +
      field("Mileage", "vehicle", "mileage", order.id, order.vehicle.mileage) +
      field("Plate", "vehicle", "plate", order.id, order.vehicle.plate) +
      "</div></section>" +
      '<section class="card stack"><label class="field wide" for="tech-notes">Technician notes<textarea id="tech-notes" data-bind="notes" data-order="' + esc(order.id) + '">' + esc(order.techNotes || "") + "</textarea></label>" +
      '<p class="callout"><strong>Simulated demo.</strong> This reads shorthand such as LF, 3mm, scored, and dirty, then fills a template. It does not call an AI service, and it does not leave this browser.</p>' +
      warn +
      '<div class="row-actions"><button class="btn btn-primary" type="button" data-action="generate" data-order="' + esc(order.id) + '">Generate inspection</button>' +
      '<button class="btn btn-secondary" type="button" data-action="load-sample" data-order="' + esc(order.id) + '">Load sample notes</button>' +
      '<button class="btn btn-secondary" type="button" data-action="add-line" data-order="' + esc(order.id) + '">Add a line</button></div>' +
      (order.sentToCustomer ? '<p class="muted">Marked as shown to the customer. Approval choices update the repair order. Nothing is sent.</p>' : '<button class="btn btn-secondary" type="button" data-action="mark-sent" data-order="' + esc(order.id) + '">Mark as shown to the customer</button>') +
      "</section></div>" +
      '<div class="stack">' + (lines || '<p class="card">No lines yet. Paste notes and generate, or add a line yourself.</p>') + quoteBox(order) +
      '<a class="btn btn-primary" href="#/approval/' + esc(order.id) + '">Preview customer approval</a>' +
      "</div></div></div>"
    );
  }

  function field(label, group, key, orderId, value) {
    return '<label class="field">' + esc(label) + '<input data-bind="' + group + '" data-order="' + esc(orderId) + '" data-key="' + key + '" value="' + esc(value || "") + '"></label>';
  }

  function newOrderForm() {
    return (
      '<div class="stack"><section class="card"><h2>New repair order</h2><p class="muted">Fictional customers only. This stays in this browser.</p>' +
      '<form id="new-order" class="stack">' +
      '<div class="fields">' +
      '<label class="field">Customer name<input id="new-name" required autocomplete="name"></label>' +
      '<label class="field">Phone<input id="new-phone" autocomplete="tel"></label>' +
      '<label class="field">Email<input id="new-email" type="email" autocomplete="email"></label>' +
      '<label class="field">Year<input id="new-year" inputmode="numeric"></label>' +
      '<label class="field">Make<input id="new-make" required></label>' +
      '<label class="field">Model<input id="new-model" required></label>' +
      '<label class="field">Mileage<input id="new-miles" inputmode="numeric"></label>' +
      '<label class="field">Plate<input id="new-plate"></label>' +
      '<label class="field wide">Technician notes<textarea id="new-notes" placeholder="LF pad 3mm, rotor scored, cab filter dirty"></textarea></label>' +
      "</div>" +
      '<div class="row-actions"><button class="btn btn-primary" type="submit">Create repair order</button><button class="btn btn-secondary" type="button" data-action="load-sample-new">Load sample notes</button></div>' +
      "</form></section>" +
      "<section><h2>Or open one</h2><div class=\"ro-list\">" +
      state.orders.map(function (order) {
        return '<a class="ro-row" href="#/builder/' + esc(order.id) + '"><span class="id">' + esc(order.id) + "</span><span>" + esc(order.customer.name) + "</span><span>" + esc(engine.vehicleLabel(order.vehicle)) + "</span></a>";
      }).join("") +
      "</div></section></div>"
    );
  }

  function viewApproval(id) {
    if (!id) {
      return '<div class="stack"><section class="card"><h2>Choose a repair order</h2><p class="muted">The phone preview writes approve and decline choices back to that repair order. Nothing is texted.</p><label class="field" for="jump-approval">Repair order<select id="jump-approval" data-jump="approval">' + orderOptions("", false) + "</select></label></section></div>";
    }
    var order = orderById(id);
    if (!order) return missing();
    var items = (order.lines || []).map(function (line) { return phoneItem(order, line); }).join("");
    var approved = engine.approvedTotals(order, state.shop);
    var recommended = engine.recommendedTotals(order, state.shop);
    var declinedCount = engine.declinedLines(order).length;
    return (
      '<div class="stack">' +
      '<label class="field" for="jump-approval">Repair order<select id="jump-approval" data-jump="approval">' + orderOptions(order.id, false) + "</select></label>" +
      '<p class="callout"><strong>Preview · simulated demo.</strong> You are standing in for the customer. Choices update ' + esc(order.id) + " in this browser. Nothing is sent.</p>" +
      '<div class="approval">' +
      '<article class="phone" aria-label="Customer approval preview">' +
      '<header class="phone-top"><p>Sample inspection</p><h2 style="color:#fff;font-size:1.45rem">' + esc(state.shop.name || "Shop") + "</h2><p>" + esc(order.customer.name) + "</p><p>" + esc(engine.vehicleLabel(order.vehicle)) + " · " + esc(miles(order.vehicle.mileage)) + "</p></header>" +
      '<div class="phone-body">' + (items || '<p>No inspection lines yet. Generate them in the builder.</p>') +
      '<section class="card"><h3>Approved so far</h3><p class="kpi-value" style="font-size:1.8rem">' + money(approved.total) + "</p><p class=\"muted\">Recommended work was " + money(recommended.total) + " before declines. Tax is " + esc(String(state.shop.taxRate)) + "%.</p></section>" +
      "<p class=\"muted\">" + esc(state.shop.address || "418 Maple Street, Portland, OR") + " · " + esc(state.shop.phone || "") + "</p>" +
      "</div></article>" +
      '<aside class="stack"><section class="card"><h2>' + esc(order.id) + "</h2><p>" + statusPill(engine.deriveStatus(order)) + "</p><p>Clicking Approve or Decline writes the choice onto the repair order. Click the same choice again to undo it.</p>" +
      (function () {
        var billable = engine.billable(order.lines);
        var pending = billable.filter(function (line) { return !line.decision; }).length;
        var progress = billable.length && pending && pending < billable.length
          ? "<p>" + (billable.length - pending) + " of " + billable.length + " recommendations decided. " + pending + " still waiting.</p>"
          : "";
        var sent = order.sentToCustomer
          ? "<p>Marked as shown to the customer. This demo still does not send anything.</p>"
          : '<button class="btn btn-secondary" type="button" data-action="mark-sent" data-order="' + esc(order.id) + '">Mark as shown to the customer</button>';
        return progress + sent;
      })() +
      '<div class="row-actions"><a class="btn btn-secondary" href="#/order/' + esc(order.id) + '">Open the repair order</a><a class="btn btn-secondary" href="#/builder/' + esc(order.id) + '">Edit lines</a>' +
      (declinedCount ? '<a class="btn btn-primary" href="#/winback">See win-back drafts</a>' : "") +
      "</div></section>" + quoteBox(order) + "</aside></div></div>"
    );
  }

  function phoneItem(order, line) {
    var amounts = engine.lineAmounts(line, state.shop);
    var cls = line.decision === "approved" ? " is-approved" : line.decision === "declined" ? " is-declined" : "";
    var controls = line.priority === "green"
      ? '<p class="muted">Looking good. This is not on the estimate.</p>'
      : '<div class="decide"><button class="btn btn-secondary" type="button" data-action="decide" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-decision="approved" aria-pressed="' + (line.decision === "approved" ? "true" : "false") + '">' + (line.decision === "approved" ? "Approved" : "Approve") + "</button>" +
        '<button class="btn btn-secondary" type="button" data-action="decide" data-order="' + esc(order.id) + '" data-line="' + esc(line.id) + '" data-decision="declined" aria-pressed="' + (line.decision === "declined" ? "true" : "false") + '">' + (line.decision === "declined" ? "Declined" : "Decline") + "</button></div>";
    return '<section class="phone-item' + cls + '"><div class="line-top">' + badge(line.priority) + "<span class=\"muted\">" + esc(line.system) + "</span></div><h3>" + esc(line.title) + "</h3><p>" + esc(line.customerText) + "</p>" + photoFigure(line.photo) +
      '<p class="line-money"><span>' + (line.priority === "green" ? "Not priced" : money(amounts.total)) + "</span></p>" + controls + "</section>";
  }

  function followupCards() {
    var cards = [];
    state.orders.forEach(function (order) {
      (order.lines || []).forEach(function (line) {
        if (line.decision !== "declined" || !line.declinedAt) return;
        engine.FOLLOWUP_DAYS.forEach(function (day) {
          var due = engine.followupDue(line, day);
          if (!due) return;
          cards.push({
            order: order,
            line: line,
            day: day,
            due: due,
            reviewedAt: line.followups && line.followups[String(day)],
            overdue: due.getTime() <= Date.now(),
            message: engine.draftMessage(state.shop, order, line, day)
          });
        });
      });
    });
    return cards;
  }

  function viewWinback() {
    var cards = followupCards();
    var columns = [
      { day: 7, title: "7-day", blurb: "First nudge, while the visit is fresh." },
      { day: 30, title: "30-day", blurb: "Still open. Pads become rotors if they wait." },
      { day: 90, title: "90-day", blurb: "Before the next oil change, or not at all." }
    ];
    var board = columns.map(function (column) {
      var mine = cards.filter(function (card) {
        return card.day === column.day && (ui.showReviewed || !card.reviewedAt);
      }).sort(function (a, b) { return a.due - b.due; });
      var body = mine.map(function (card) { return draftCard(card); }).join("");
      return '<section class="column" aria-label="' + column.title + ' follow-ups"><h2>' + column.title + "</h2><p class=\"muted\">" + column.blurb + "</p>" +
        (body || '<p class="card">Nothing in this bucket.</p>') + "</section>";
    }).join("");
    var tone = state.shop.tone === "straight" ? "Straight" : state.shop.tone === "formal" ? "Formal" : "Neighborly";
    return (
      '<div class="stack">' +
      '<p class="sample-banner"><strong>Nothing sends.</strong> These drafts are for a person to review. Mark reviewed, or copy the text. BayBrief does not text or email anyone. Voice right now: ' + esc(tone) + '. Change it in <a href="#/settings">Settings</a>.</p>' +
      '<div class="row-actions"><button class="btn btn-secondary btn-small" type="button" data-action="toggle-reviewed" aria-pressed="' + (ui.showReviewed ? "true" : "false") + '">' + (ui.showReviewed ? "Hide reviewed" : "Show reviewed") + "</button></div>" +
      '<div class="board">' + board + "</div></div>"
    );
  }

  function draftCard(card) {
    var tag = card.reviewedAt ? '<span class="rev-tag">Reviewed</span>' : card.overdue ? '<span class="due-tag">Due</span>' : '<span class="sched-tag">Scheduled</span>';
    var reviewBtn = card.reviewedAt
      ? '<button class="btn btn-secondary btn-small" type="button" data-action="undo-followup" data-order="' + esc(card.order.id) + '" data-line="' + esc(card.line.id) + '" data-day="' + card.day + '">Undo review</button>'
      : '<button class="btn btn-secondary btn-small" type="button" data-action="review-followup" data-order="' + esc(card.order.id) + '" data-line="' + esc(card.line.id) + '" data-day="' + card.day + '">Mark reviewed</button>';
    return (
      '<article class="card"><div class="line-top">' + tag + badge(card.line.priority) + "</div>" +
      "<h3>" + esc(card.line.title) + "</h3>" +
      "<p>" + esc(card.order.customer.name) + " · " + esc(engine.vehicleLabel(card.order.vehicle)) + "</p>" +
      "<p class=\"muted\">" + esc(dueLabel(card.due)) + " · " + esc(formatWhen(card.due)) + " · " + esc(card.order.id) + "</p>" +
      '<p class="draft">' + esc(card.message) + "</p>" +
      '<div class="row-actions">' + reviewBtn +
      '<button class="btn btn-primary btn-small" type="button" data-action="copy-draft" data-order="' + esc(card.order.id) + '" data-line="' + esc(card.line.id) + '" data-day="' + card.day + '">Copy</button>' +
      '<a class="btn btn-ghost btn-small" href="#/approval/' + esc(card.order.id) + '">Open approval</a></div></article>'
    );
  }

  function viewSettings() {
    var tone = state.shop.tone || "neighborly";
    function radio(value, title, detail) {
      return '<label class="tone"><input type="radio" name="tone" value="' + value + '" data-bind="tone"' + (tone === value ? " checked" : "") + "><span>" + title + "</span><small>" + detail + "</small></label>";
    }
    return (
      '<div class="stack"><section class="card stack"><h2>Shop settings</h2><p class="muted">Used for quotes and draft texts. Saved in this browser with the sample repair orders. Maple Street Auto starts here as a fictional shop.</p>' +
      '<div class="fields">' +
      shopField("Shop name", "name", state.shop.name, "text") +
      shopField("Advisor name", "advisor", state.shop.advisor, "text") +
      shopField("Phone", "phone", state.shop.phone, "tel") +
      shopField("Address", "address", state.shop.address, "text") +
      shopField("Labor rate ($/hr)", "laborRate", state.shop.laborRate, "number") +
      shopField("Tax rate (%)", "taxRate", state.shop.taxRate, "number") +
      "</div><p id=\"rate-preview\">" + esc(ratePreview()) + "</p></section>" +
      '<section class="card stack"><h2>Message tone</h2><p class="muted">Drafts on the win-back board use this voice. A person still reviews them.</p><div class="tones">' +
      radio("neighborly", "Neighborly", "Sounds like the advisor texting a regular.") +
      radio("straight", "Straight", "Short, with the fact and the phone number.") +
      radio("formal", "Formal", "A letter, still about one deferred job.") +
      '</div><h3>7-day draft with the current tone</h3><p class="draft" id="tone-preview">' + esc(toneSample()) + "</p></section>" +
      '<section class="card"><h2>Reset</h2><p>Puts Maple Street Auto and the sample repair orders back. Waitlist signups on the marketing page are stored separately and stay.</p><button class="btn btn-danger" type="button" data-action="reset-ask">Reset demo data</button></section></div>'
    );
  }

  function shopField(label, key, value, type) {
    var extra = type === "number" ? ' min="0" step="' + (key === "taxRate" ? "0.1" : "1") + '" inputmode="decimal"' : "";
    return '<label class="field">' + esc(label) + '<input type="' + type + '"' + extra + ' data-bind="shop" data-key="' + key + '" value="' + esc(value == null ? "" : value) + '"></label>';
  }

  function missing() {
    return '<section class="card"><h2>That repair order is not in this browser.</h2><p><a href="#/orders">Back to repair orders</a></p></section>';
  }

  function view(current) {
    if (current.name === "orders") return viewOrders();
    if (current.name === "order") return viewOrder(current.id);
    if (current.name === "builder") return viewBuilder(current.id);
    if (current.name === "approval") return viewApproval(current.id);
    if (current.name === "winback") return viewWinback();
    if (current.name === "settings") return viewSettings();
    return viewDashboard();
  }

  function paintChrome(current) {
    var title = TITLES[current.name] || "BayBrief";
    document.title = title + " · BayBrief";
    var heading = document.getElementById("view-title");
    if (heading) heading.textContent = title;
    document.querySelectorAll("[data-shop-name]").forEach(function (node) {
      node.textContent = state.shop.name || "Your shop";
    });
    document.querySelectorAll("[data-nav]").forEach(function (link) {
      var on = link.getAttribute("data-nav") === current.name || (link.getAttribute("data-nav") === "orders" && current.name === "order");
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    var due = counts().due;
    var pill = document.getElementById("win-count");
    if (pill) {
      pill.hidden = due === 0;
      pill.textContent = String(due);
    }
  }

  function syncNav() {
    var sidebar = document.getElementById("sidebar");
    var toggle = document.querySelector("[data-action='nav-toggle']");
    var mobile = window.matchMedia("(max-width: 860px)").matches;
    var open = document.body.classList.contains("nav-open");
    if (!sidebar) return;
    if (mobile && !open) sidebar.setAttribute("inert", "");
    else sidebar.removeAttribute("inert");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function filterList() {
    var rows = document.querySelectorAll("[data-ro-row]");
    if (!rows.length || !document.getElementById("ro-search")) return;
    var query = ui.query.trim().toLowerCase();
    var visible = 0;
    rows.forEach(function (row) {
      var hay = row.getAttribute("data-hay") || "";
      var show = (!query || hay.indexOf(query) !== -1) && (ui.filter === "all" || row.getAttribute("data-status") === ui.filter);
      row.hidden = !show;
      if (show) visible += 1;
    });
    var empty = document.getElementById("ro-empty");
    if (empty) empty.hidden = visible !== 0;
  }

  function render() {
    var current = route();
    var key = current.name + "/" + current.id;
    var main = document.getElementById("main");
    var focusSelector = null;
    var active = document.activeElement;
    if (active && active.getAttribute && active.getAttribute("data-action") === "decide") {
      focusSelector = '[data-action="decide"][data-line="' + active.getAttribute("data-line") + '"][data-decision="' + active.getAttribute("data-decision") + '"]';
    }
    main.innerHTML = view(current);
    paintChrome(current);
    var search = document.getElementById("ro-search");
    if (search) {
      search.value = ui.query;
      filterList();
    }
    if (key !== lastRoute) {
      window.scrollTo(0, 0);
      if (lastRoute) main.focus();
      lastRoute = key;
      ui.regenFor = "";
      ui.armDelete = "";
    } else if (focusSelector) {
      var again = document.querySelector(focusSelector);
      if (again) again.focus();
    }
    syncNav();
  }

  function openDialog() {
    var dialog = document.getElementById("dialog");
    lastFocus = document.activeElement;
    dialog.hidden = false;
    var confirmBtn = dialog.querySelector("[data-action='reset-confirm']");
    if (confirmBtn) confirmBtn.focus();
  }

  function closeDialog() {
    document.getElementById("dialog").hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function hasDecisions(order) {
    return (order.lines || []).some(function (line) { return line.decision; });
  }

  function generate(order, force) {
    var notes = order.techNotes || "";
    if (!notes.trim()) {
      toast("Paste technician notes first. Commas separate findings.");
      return;
    }
    if (!force && hasDecisions(order)) {
      ui.regenFor = order.id;
      render();
      return;
    }
    var lines = engine.parseNotes(notes);
    if (!lines.length) {
      toast("No findings recognized. Try “LF pad 3mm, cab filter dirty.”");
      return;
    }
    lines.forEach(function (line, index) { line.id = order.id + "-" + (index + 1) + "-" + engine.uid("n").slice(-4); });
    order.lines = lines;
    ui.regenFor = "";
    persist();
    render();
    toast("Inspection drafted in this browser. Edit any line before a customer sees it. This was a template, not a live model.");
  }

  function decide(order, line, decision) {
    if (line.priority === "green") return;
    if (line.decision === decision) {
      line.decision = null;
      line.decidedAt = null;
      line.declinedAt = null;
      line.followups = engine.blankFollowups();
      toast("Choice cleared. The line is waiting again.");
    } else {
      line.decision = decision;
      line.decidedAt = new Date().toISOString();
      order.sentToCustomer = true;
      if (decision === "declined") {
        line.declinedAt = line.decidedAt;
        line.followups = engine.blankFollowups();
        toast("Declined. Drafts are on the win-back board at 7, 30, and 90 days. Nothing was sent.");
      } else {
        line.declinedAt = null;
        toast("Approved on " + order.id + ".");
      }
    }
    persist();
    render();
  }

  function createOrder(form) {
    var name = form.querySelector("#new-name").value.trim();
    var make = form.querySelector("#new-make").value.trim();
    var model = form.querySelector("#new-model").value.trim();
    if (!name || !make || !model) {
      toast("Add a customer name, make, and model.");
      return;
    }
    var max = 1800;
    state.orders.forEach(function (order) {
      var num = parseInt(String(order.id).replace(/\D/g, ""), 10);
      if (num > max) max = num;
    });
    var order = {
      id: "RO-" + (max + 1),
      openedAt: new Date().toISOString(),
      sentToCustomer: false,
      sample: false,
      advisor: state.shop.advisor,
      tech: "Alex Kim",
      customer: {
        name: name,
        phone: form.querySelector("#new-phone").value.trim(),
        email: form.querySelector("#new-email").value.trim()
      },
      vehicle: {
        year: form.querySelector("#new-year").value.trim(),
        make: make,
        model: model,
        mileage: form.querySelector("#new-miles").value.trim(),
        plate: form.querySelector("#new-plate").value.trim()
      },
      techNotes: form.querySelector("#new-notes").value,
      lines: []
    };
    state.orders.unshift(order);
    persist();
    toast(order.id + " created. Generate the inspection when the notes look right.");
    location.hash = "#/builder/" + order.id;
  }

  function clampNumber(key, value) {
    var number = Number(value);
    if (isNaN(number) || number < 0) number = 0;
    if (key === "taxRate" && number > 30) number = 30;
    if (key === "laborRate" && number > 2000) number = 2000;
    return engine.round2(number);
  }

  function onClick(event) {
    var button = event.target.closest("[data-action]");
    if (button && button.closest("#sidebar") == null) {
      /* continue */
    }
    if (event.target.closest(".side-nav a, .scrim")) {
      document.body.classList.remove("nav-open");
      syncNav();
    }
    if (!button) return;
    var action = button.getAttribute("data-action");
    var order = orderById(button.getAttribute("data-order"));
    var line = order ? lineById(order, button.getAttribute("data-line")) : null;

    if (action === "nav-toggle") {
      document.body.classList.toggle("nav-open");
      syncNav();
    } else if (action === "nav-close") {
      document.body.classList.remove("nav-open");
      syncNav();
    } else if (action === "reset-ask") {
      openDialog();
    } else if (action === "reset-cancel") {
      closeDialog();
    } else if (action === "reset-confirm") {
      state = store.reset();
      ui.query = "";
      ui.filter = "all";
      ui.showReviewed = false;
      ui.regenFor = "";
      ui.armDelete = "";
      closeDialog();
      toast("Demo data restored. Maple Street Auto is back to the sample repair orders.");
      if ((location.hash || "") !== "#/dashboard") location.hash = "#/dashboard";
      else render();
    } else if (action === "filter") {
      ui.filter = button.getAttribute("data-filter");
      document.querySelectorAll("[data-action='filter']").forEach(function (chip) {
        chip.setAttribute("aria-pressed", chip.getAttribute("data-filter") === ui.filter ? "true" : "false");
      });
      filterList();
    } else if (action === "generate" && order) {
      generate(order, false);
    } else if (action === "generate-force" && order) {
      generate(order, true);
    } else if (action === "generate-cancel") {
      ui.regenFor = "";
      render();
    } else if (action === "load-sample" && order) {
      order.techNotes = engine.SAMPLE_NOTES;
      persist();
      render();
      toast("Sample notes loaded. Generate the inspection when you are ready.");
    } else if (action === "load-sample-new") {
      var area = document.getElementById("new-notes");
      if (area) {
        area.value = engine.SAMPLE_NOTES;
        area.focus();
      }
      toast("Sample notes loaded into the new repair order.");
    } else if (action === "add-line" && order) {
      var added = engine.manualLine();
      added.id = order.id + "-" + engine.uid("m");
      order.lines = order.lines || [];
      order.lines.push(added);
      persist();
      render();
    } else if (action === "remove-line" && order && line) {
      order.lines = order.lines.filter(function (item) { return item.id !== line.id; });
      persist();
      render();
    } else if (action === "mark-sent" && order) {
      order.sentToCustomer = true;
      persist();
      render();
      toast(order.id + " is marked as shown to the customer. Nothing was sent.");
    } else if (action === "decide" && order && line) {
      decide(order, line, button.getAttribute("data-decision"));
    } else if (action === "copy-draft" && order && line) {
      var day = Number(button.getAttribute("data-day"));
      copyText(engine.draftMessage(state.shop, order, line, day));
    } else if (action === "review-followup" && line) {
      var reviewDay = String(button.getAttribute("data-day"));
      line.followups = line.followups || engine.blankFollowups();
      line.followups[reviewDay] = new Date().toISOString();
      persist();
      render();
      toast("Marked reviewed. The draft stays in this browser, and nothing was sent.");
    } else if (action === "undo-followup" && line) {
      var undoDay = String(button.getAttribute("data-day"));
      if (line.followups) line.followups[undoDay] = null;
      persist();
      render();
    } else if (action === "toggle-reviewed") {
      ui.showReviewed = !ui.showReviewed;
      render();
    } else if (action === "delete-arm" && order) {
      ui.armDelete = order.id;
      render();
    } else if (action === "delete-order" && order) {
      state.orders = state.orders.filter(function (item) { return item.id !== order.id; });
      ui.armDelete = "";
      persist();
      toast(order.id + " deleted from this browser.");
      location.hash = "#/orders";
    }
  }

  function onInput(event) {
    var input = event.target;
    if (input.id === "ro-search") {
      ui.query = input.value;
      filterList();
      return;
    }
    var bind = input.getAttribute("data-bind");
    if (!bind) return;
    if (bind === "shop") {
      var key = input.getAttribute("data-key");
      state.shop[key] = input.type === "number" ? clampNumber(key, input.value === "" ? 0 : input.value) : input.value;
      persist();
      refreshMoney();
      return;
    }
    var order = orderById(input.getAttribute("data-order"));
    if (!order) return;
    if (bind === "notes") {
      order.techNotes = input.value;
      persist();
      return;
    }
    if (bind === "customer" || bind === "vehicle") {
      order[bind][input.getAttribute("data-key")] = input.value;
      persist();
      return;
    }
    if (bind === "line") {
      var line = lineById(order, input.getAttribute("data-line"));
      var fieldKey = input.getAttribute("data-key");
      if (!line || input.tagName === "SELECT") return;
      if (fieldKey === "parts" || fieldKey === "laborHours") {
        if (input.value === "") return;
        line[fieldKey] = clampNumber(fieldKey, input.value);
      } else {
        line[fieldKey] = input.value;
        if (fieldKey === "title") {
          line.smsHook = input.value.charAt(0).toLowerCase() + input.value.slice(1);
        }
        if (fieldKey === "customerText") {
          var sentence = input.value.split(". ")[0].replace(/\.$/, "");
          line.smsHook = sentence.charAt(0).toLowerCase() + sentence.slice(1);
        }
      }
      persist();
      refreshMoney();
    }
  }

  function onChange(event) {
    var input = event.target;
    if (input.getAttribute("data-jump")) {
      var next = input.value;
      location.hash = next ? "#/" + input.getAttribute("data-jump") + "/" + next : "#/" + input.getAttribute("data-jump");
      return;
    }
    if (input.getAttribute("data-bind") === "tone") {
      state.shop.tone = input.value;
      persist();
      var preview = document.getElementById("tone-preview");
      if (preview) preview.textContent = toneSample();
      return;
    }
    if (input.getAttribute("data-bind") === "shop" && input.type === "number") {
      var key = input.getAttribute("data-key");
      state.shop[key] = clampNumber(key, input.value === "" ? 0 : input.value);
      input.value = state.shop[key];
      persist();
      render();
      return;
    }
    if (input.getAttribute("data-bind") !== "line") return;
    var order = orderById(input.getAttribute("data-order"));
    var line = order && lineById(order, input.getAttribute("data-line"));
    if (!line) return;
    var fieldKey = input.getAttribute("data-key");
    if (fieldKey === "priority") {
      var nextPriority = input.value;
      if (nextPriority !== "green" && line.priority === "green" && !Number(line.parts) && !Number(line.laborHours)) {
        line.parts = 50;
        line.laborHours = 0.5;
      }
      line.priority = nextPriority;
      if (nextPriority === "green") {
        line.decision = null;
        line.decidedAt = null;
        line.declinedAt = null;
      }
    } else if (fieldKey === "photo") {
      line.photo = input.value || null;
    } else if (fieldKey === "parts" || fieldKey === "laborHours") {
      line[fieldKey] = clampNumber(fieldKey, input.value === "" ? 0 : input.value);
    }
    persist();
    render();
  }

  function onSubmit(event) {
    if (event.target.id === "new-order") {
      event.preventDefault();
      createOrder(event.target);
    }
  }

  function onKey(event) {
    if (event.key === "Escape") {
      if (!document.getElementById("dialog").hidden) closeDialog();
      if (document.body.classList.contains("nav-open")) {
        document.body.classList.remove("nav-open");
        syncNav();
      }
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.body.addEventListener("click", onClick);
    document.body.addEventListener("input", onInput);
    document.body.addEventListener("change", onChange);
    document.body.addEventListener("submit", onSubmit);
    document.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", render);
    window.addEventListener("resize", syncNav);
    render();
  });
})();
