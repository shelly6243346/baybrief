(function () {
  "use strict";

  var KEY = "baybrief.waitlist.v1";

  function onReady(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  function readList() {
    try {
      var parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function writeList(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (err) {
      return false;
    }
  }

  function setFieldError(input, message) {
    var err = document.getElementById(input.id + "-error");
    if (message) {
      input.setAttribute("aria-invalid", "true");
      if (err) err.textContent = message;
    } else {
      input.removeAttribute("aria-invalid");
      if (err) err.textContent = "";
    }
  }

  onReady(function () {
    var toggle = document.querySelector(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (toggle && links) {
      toggle.addEventListener("click", function () {
        var open = links.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      links.addEventListener("click", function (event) {
        if (event.target.closest("a")) {
          links.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        }
      });
    }

    var header = document.querySelector(".site-header");
    if (header) {
      var onScroll = function () {
        header.classList.toggle("is-scrolled", window.scrollY > 4);
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    var form = document.getElementById("waitlist-form");
    if (!form) return;
    var success = document.getElementById("waitlist-success");
    var countLine = document.getElementById("waitlist-count");
    var again = document.getElementById("waitlist-again");

    function paintCount() {
      if (!countLine) return;
      var count = readList().length;
      countLine.textContent = count
        ? "This browser already has " + count + " demo signup" + (count === 1 ? "" : "s") + " saved locally."
        : "";
    }
    paintCount();

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = document.getElementById("waitlist-name");
      var shop = document.getElementById("waitlist-shop");
      var email = document.getElementById("waitlist-email");
      var bays = document.getElementById("waitlist-bays");
      var ok = true;

      setFieldError(name, name.value.trim() ? "" : "Enter your name.");
      setFieldError(shop, shop.value.trim() ? "" : "Enter the shop name.");
      var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim());
      setFieldError(email, emailOk ? "" : "Enter a valid email address.");
      var bayCount = Number(bays.value);
      var baysOk = bays.value !== "" && Number.isInteger(bayCount) && bayCount >= 1 && bayCount <= 99;
      setFieldError(bays, baysOk ? "" : "Enter the number of bays, from 1 to 99.");
      if (!name.value.trim() || !shop.value.trim() || !emailOk || !baysOk) ok = false;
      if (!ok) {
        var firstInvalid = form.querySelector("[aria-invalid='true']");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      var entry = {
        name: name.value.trim(),
        shop: shop.value.trim(),
        email: email.value.trim(),
        bays: bayCount,
        at: new Date().toISOString()
      };
      var list = readList();
      list.push(entry);
      var saved = writeList(list);
      var first = entry.name.split(/\s+/)[0];
      success.hidden = false;
      form.hidden = true;
      success.querySelector("h3").textContent = "You're on the list, " + first + ".";
      success.querySelector("p").textContent = saved
        ? "This demo saved the signup in this browser only. Nothing was sent to a server, and nobody from BayBrief will email " + entry.email + "."
        : "This browser blocked local storage, so the signup is only on this page until you leave. Nothing was sent to a server.";
      paintCount();
      success.focus();
    });

    if (again) {
      again.addEventListener("click", function () {
        form.hidden = false;
        success.hidden = true;
        form.reset();
        ["waitlist-name", "waitlist-shop", "waitlist-email", "waitlist-bays"].forEach(function (id) {
          setFieldError(document.getElementById(id), "");
        });
        document.getElementById("waitlist-name").focus();
      });
    }
  });
})();
