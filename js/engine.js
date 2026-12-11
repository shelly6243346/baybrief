/* BayBrief inspection simulator.
   Runs entirely in the browser. Keyword rules and templates — not a live model. */
(function (root) {
  "use strict";

  var FOLLOWUP_DAYS = [7, 30, 90];

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function money(n) {
    return round2(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }

  function num(n) {
    if (n == null || isNaN(n)) return "";
    return String(Math.round(Number(n) * 10) / 10).replace(/\.0$/, "");
  }

  function uid(prefix) {
    return (
      prefix +
      "-" +
      Math.random().toString(36).slice(2, 8) +
      Date.now().toString(36).slice(-3)
    );
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function titleCaseName(name) {
    if (!name) return "";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  var SAMPLE_NOTES =
    "LF pad 3mm, rotor scored, cab filter dirty\n" +
    "RR tire 3/32, nail in tread\n" +
    "battery 12.1v\n" +
    "wipers streaking";

  function detectPosition(text) {
    if (/\bboth\s+fronts?\b|\blf\s*(?:&|and|\+|\/)\s*rf\b|\bfront\s+axle\b/i.test(text)) {
      return "Front";
    }
    if (/\bboth\s+rears?\b|\blr\s*(?:&|and|\+|\/)\s*rr\b|\brear\s+axle\b/i.test(text)) {
      return "Rear";
    }
    if (/\bleft[\s-]*front\b|\blf\b|\bl\/f\b/i.test(text)) return "Left front";
    if (/\bright[\s-]*front\b|\brf\b|\br\/f\b/i.test(text)) return "Right front";
    if (/\bleft[\s-]*rear\b|\blr\b|\bl\/r\b/i.test(text)) return "Left rear";
    if (/\bright[\s-]*rear\b|\brr\b|\br\/r\b/i.test(text)) return "Right rear";
    if (/\ball[\s-]*(?:four|around)\b/i.test(text)) return "All four";
    if (/\bfronts?\b/i.test(text)) return "Front";
    if (/\brears?\b/i.test(text)) return "Rear";
    return null;
  }

  function findMm(text) {
    var match = String(text).match(/(\d+(?:\.\d+)?)\s*mm\b/i);
    return match ? parseFloat(match[1]) : null;
  }

  function find32(text) {
    var match = String(text).match(/(\d+(?:\.\d+)?)\s*\/\s*32/);
    return match ? parseFloat(match[1]) : null;
  }

  function findVolts(text) {
    var match = String(text).match(/(\d+(?:\.\d+)?)\s*v(?:olts?)?\b/i);
    return match ? parseFloat(match[1]) : null;
  }

  function isVehicleHeader(text) {
    if (/^\s*vin\b/i.test(text) || /^\s*plate\b/i.test(text)) return true;
    if (!/^\s*(19|20)\d{2}\b/.test(text)) return false;
    return /\b(mi|miles|mile|vin|honda|toyota|ford|chevy|chevrolet|subaru|mazda|nissan|hyundai|kia|bmw|audi|volkswagen|vw|jeep|ram|gmc|lexus|acura|volvo|mercedes|dodge|chrysler|buick|cadillac|tesla|outback|camry|cr-?v|f-?150|rav4|cx-?5|equinox|truck|sedan|suv)\b/i.test(
      text
    );
  }

  function shouldStartNewClause(text) {
    if (detectPosition(text)) return true;
    return /\b(pads?|rotors?|discs?|filters?|tires?|tread|battery|batteries|wipers?|oil|coolant|antifreeze|belts?|plugs?|alignment|shocks?|struts?|joints?|boots?|fluid|exhaust|muffler|bearings?|bulbs?|headlights?|taillights?|transmission|trans|serpentine|cabin|alternator|brakes?|a\/c|alignment)\b/i.test(
      text
    );
  }

  function isContinuation(prev, bit) {
    var trimmed = bit.trim();
    if (
      /^(moderate|heavy|slight|minor|severe|dirty|scored|grooved|warped|worn|low|high|ok|okay|good|bad|cracked|torn|weak|soon|leaking|noisy|grinding|pulsing|streaking|clean|clogged|black|glazed|frayed|pulsates?|metal(?:\s*to\s*metal)?)$/i.test(
        trimmed
      )
    ) {
      return true;
    }
    if (/^\d/.test(trimmed) && trimmed.length < 18) return true;
    if (/\b(nail|screw|puncture|hole)\b/i.test(bit) && /\b(tire|tread)\b/i.test(prev)) return true;
    if (/\bpulls?\b/i.test(bit) && /\balignment\b/i.test(prev)) return true;
    return false;
  }

  function splitCommas(line) {
    var bits = line.split(/\s*,\s*/);
    var merged = [];
    bits.forEach(function (bit) {
      bit = bit.trim();
      if (!bit) return;
      if (!merged.length) {
        merged.push(bit);
        return;
      }
      var prev = merged[merged.length - 1];
      if (!shouldStartNewClause(bit) || isContinuation(prev, bit)) {
        merged[merged.length - 1] = prev + ", " + bit;
      } else {
        merged.push(bit);
      }
    });
    return merged;
  }

  function splitCompounds(text) {
    var hasPad = /\bpads?\b/i.test(text);
    var rotorAt = text.search(/\brotors?\b|\bdiscs?\b/i);
    if (hasPad && rotorAt > 0) {
      return [text.slice(0, rotorAt).trim(), text.slice(rotorAt).trim()].filter(Boolean);
    }
    return [text];
  }

  function clausesFrom(raw) {
    var clauses = [];
    String(raw || "")
      .replace(/\r/g, "")
      .split(/\n+/)
      .forEach(function (line) {
        line.split(/\s*;\s*/).forEach(function (part) {
          splitCommas(part).forEach(function (bit) {
            splitCompounds(bit).forEach(function (piece) {
              var cleaned = piece.replace(/^[\-\*\u2022]+\s*/, "").replace(/\.+$/, "").trim();
              if (cleaned) clauses.push(cleaned);
            });
          });
        });
      });
    return clauses;
  }

  function blankFollowups() {
    return { "7": null, "30": null, "90": null };
  }

  function makeLine(partial) {
    var priority = partial.priority || "yellow";
    var green = priority === "green";
    return {
      id: partial.id || uid("ln"),
      system: partial.system || "Other",
      title: partial.title || "Inspection note",
      customerText: partial.customerText || "",
      smsHook: partial.smsHook || partial.title || "an open item from the inspection",
      priority: priority,
      parts: green ? 0 : round2(partial.parts || 0),
      laborHours: green ? 0 : round2(partial.laborHours || 0),
      photo: partial.photo || null,
      decision: null,
      decidedAt: null,
      declinedAt: null,
      followups: blankFollowups(),
      source: partial.source || "simulator"
    };
  }

  function named(pos, noun) {
    return titleCaseName((pos ? pos + " " : "") + noun);
  }

  function hook(pos, rest) {
    var name = (pos ? pos.toLowerCase() + " " : "") + rest;
    return name.charAt(0).toLowerCase() + name.slice(1);
  }

  function goodWords(text) {
    return /\b(good|ok|okay|fine|healthy|passed|pass|clean|new|smooth|dry|within spec)\b/i.test(text);
  }

  function matchPads(text, pos) {
    if (!/\bpads?\b/i.test(text)) return null;
    if (/\bfluid\b/i.test(text)) return null;
    var where = named(pos, "brake pads");
    var mm = findMm(text);
    if (mm == null && !/\/\s*32/.test(text)) {
      var bare = text.match(/\b(\d+(?:\.\d+)?)\b/);
      if (bare && parseFloat(bare[1]) > 0 && parseFloat(bare[1]) <= 14) mm = parseFloat(bare[1]);
    }
    var metal = /metal/i.test(text);
    var priority = "yellow";
    var customerText;
    var sms;
    if (metal || (mm != null && mm <= 2)) {
      priority = "red";
      customerText = mm != null
        ? where + " are worn to " + num(mm) + " mm (new is ~10 mm). That is at the replacement limit. Recommend replacing them now, before the backing plate cuts the rotor."
        : where + " are worn down to metal. Recommend replacing them now, before the rotor is damaged.";
      sms = where.toLowerCase() + (mm != null ? " are worn to " + num(mm) + " mm (new is about 10 mm)" : " are worn to metal");
    } else if (mm != null && mm <= 4) {
      priority = "yellow";
      customerText = where + " are worn to " + num(mm) + " mm (new is ~10 mm). Recommend replacing soon.";
      sms = where.toLowerCase() + " are worn to " + num(mm) + " mm (new is about 10 mm)";
    } else if (mm != null && mm <= 6) {
      priority = "yellow";
      customerText = where + " measure " + num(mm) + " mm (new is ~10 mm). They have some life left. Plan on replacing them in the next few visits.";
      sms = where.toLowerCase() + " measure " + num(mm) + " mm and should be planned for soon";
    } else if (mm != null) {
      priority = "green";
      customerText = where + " measure " + num(mm) + " mm. New pads are about 10 mm, so these are healthy. No pad work today.";
      sms = where.toLowerCase() + " measure a healthy " + num(mm) + " mm";
    } else if (goodWords(text)) {
      priority = "green";
      customerText = where + " look good. No pad work today.";
      sms = where.toLowerCase() + " look good";
    } else if (/\bworn|low|thin|need/i.test(text)) {
      priority = "yellow";
      customerText = where + " are worn. Recommend replacing them soon. We did not get a millimeter reading in the note, so confirm the measurement before the quote goes out.";
      sms = where.toLowerCase() + " are worn and due for replacement";
    } else {
      priority = "yellow";
      customerText = where + " were flagged in the technician's notes. Recommend a measurement and a quote before the customer decides.";
      sms = where.toLowerCase() + " were flagged on the inspection";
    }
    var axle = pos === "Front" || pos === "Rear" || pos === "All four";
    var parts = pos === "All four" ? 268 : 148;
    var hours = pos === "All four" ? 2.1 : 1.2;
    return makeLine({
      system: "Brakes",
      title: where,
      customerText: customerText,
      smsHook: sms,
      priority: priority,
      parts: parts,
      laborHours: hours,
      photo: "pads",
      axleNote: axle ? "" : "Quoted as an axle set (both wheels on that end)."
    });
  }

  function matchRotor(text, pos) {
    if (!/\brotors?\b|\bdiscs?\b/i.test(text)) return null;
    if (/\bpads?\b/i.test(text)) return null;
    var where = named(pos, /\bdiscs?\b/i.test(text) ? "brake disc" : "brake rotor");
    var priority = "yellow";
    var customerText;
    var sms;
    if (/\bcrack|below min|under spec|under minimum|too thin/i.test(text)) {
      priority = "red";
      customerText = "The " + where.toLowerCase() + " is below the safe thickness (or cracked). Recommend replacing it. A thin rotor can warp or crack under hard braking.";
      sms = "the " + where.toLowerCase() + " is below the safe thickness";
    } else if (goodWords(text) && !/\bscor|groov|warp|puls|lip|rust ridge/i.test(text)) {
      priority = "green";
      customerText = "The " + where.toLowerCase() + " is smooth and within spec. No rotor work today.";
      sms = "the " + where.toLowerCase() + " is in good shape";
    } else if (/\bwarp|puls/i.test(text)) {
      priority = "yellow";
      customerText = "The " + where.toLowerCase() + " is warped, which is the pulse you can feel in the brake pedal. Recommend replacement so the new pads have a flat surface to bed into.";
      sms = "the " + where.toLowerCase() + " is warped and pulsing the pedal";
    } else {
      priority = "yellow";
      customerText = "The " + where.toLowerCase() + " is scored. Recommend resurfacing or replacement with the pads so the new pads bed in evenly.";
      sms = "the " + where.toLowerCase() + " is scored";
    }
    var plural = /\brotors\b|\bdiscs\b/i.test(text) || pos === "Front" || pos === "Rear" || pos === "All four";
    return makeLine({
      system: "Brakes",
      title: plural && pos !== "Left front" && pos !== "Right front" && pos !== "Left rear" && pos !== "Right rear"
        ? named(pos, "brake rotors")
        : where,
      customerText: customerText,
      smsHook: sms,
      priority: priority,
      parts: plural ? 192 : 96,
      laborHours: plural ? 0.7 : 0.4,
      photo: "rotor"
    });
  }

  function matchCabin(text) {
    if (!/\bcabin\b|\bcab\s*filter\b|\bpollen\b/i.test(text)) return null;
    if (goodWords(text) && !/\bdirty|clog|black|smell/i.test(text)) {
      return makeLine({
        system: "Filters",
        title: "Cabin air filter",
        customerText: "The cabin air filter is clean. No filter work today.",
        smsHook: "the cabin air filter is clean",
        priority: "green",
        parts: 0,
        laborHours: 0,
        photo: "filter"
      });
    }
    return makeLine({
      system: "Filters",
      title: "Cabin air filter",
      customerText: "The cabin air filter is dirty. A clogged filter weakens airflow from the vents and lets dust into the cabin. Recommend replacing it.",
      smsHook: "the cabin air filter is dirty",
      priority: "yellow",
      parts: 34,
      laborHours: 0.3,
      photo: "filter"
    });
  }

  function matchAir(text) {
    if (!/\bair filter\b|\bengine filter\b/i.test(text)) return null;
    if (/\bcabin|cab\s*filter|pollen/i.test(text)) return null;
    if (goodWords(text) && !/\bdirty|clog|black/i.test(text)) {
      return makeLine({
        system: "Filters",
        title: "Engine air filter",
        customerText: "The engine air filter is clean. No filter work today.",
        smsHook: "the engine air filter is clean",
        priority: "green",
        photo: "filter"
      });
    }
    return makeLine({
      system: "Filters",
      title: "Engine air filter",
      customerText: "The engine air filter is dirty. A clogged filter makes the engine work harder for air. Recommend replacing it.",
      smsHook: "the engine air filter is dirty",
      priority: "yellow",
      parts: 28,
      laborHours: 0.2,
      photo: "filter"
    });
  }

  function matchTire(text, pos) {
    if (!/\btires?\b|\btread\b|\bpuncture\b/i.test(text) && !(/\bnail\b|\bscrew\b/i.test(text) && /\btread\b/i.test(text))) {
      return null;
    }
    var where = named(pos, /\btires\b/i.test(text) || pos === "Front" || pos === "Rear" || pos === "All four" ? "tires" : "tire");
    var depth = find32(text);
    var nail = /\bnail\b|\bscrew\b|\bpuncture\b|\bhole\b/i.test(text);
    var priority;
    var customerText;
    var sms;
    if (nail) {
      priority = "red";
      customerText =
        "The " + where.toLowerCase() + " has a puncture" +
        (depth != null ? " and " + num(depth) + "/32 of tread left" : "") +
        ". Recommend a patch only if the hole is in the tread and the tire still has safe depth. Otherwise replace it. Do not keep driving on a leaking tire.";
      sms = "the " + where.toLowerCase() + " has a puncture" + (depth != null ? " with " + num(depth) + "/32 tread" : "");
    } else if (depth != null && depth <= 2) {
      priority = "red";
      customerText = "The " + where.toLowerCase() + " " + (where === "Tires" || /tires$/.test(where) ? "have " : "has ") + num(depth) + "/32 of tread left. 2/32 is the legal minimum in most states, and wet grip is already poor. Recommend replacement now.";
      sms = "the " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "are" : "is") + " down to " + num(depth) + "/32 tread";
    } else if (depth != null && depth <= 4) {
      priority = "yellow";
      customerText = "The " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "have " : "has ") + num(depth) + "/32 of tread left. New tires start near 10/32. Recommend planning a replacement before the next wet season.";
      sms = "the " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "have" : "has") + " " + num(depth) + "/32 tread left";
    } else if (depth != null) {
      priority = "green";
      customerText = "The " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "have " : "has ") + num(depth) + "/32 of tread. That is healthy. No tire work today.";
      sms = "the " + where.toLowerCase() + " tread is healthy at " + num(depth) + "/32";
    } else if (/\bbald|cord|wire showing|flat\b/i.test(text)) {
      priority = "red";
      customerText = "The " + where.toLowerCase() + " is unsafe to leave in service. Recommend replacement before the vehicle goes back on the road.";
      sms = "the " + where.toLowerCase() + " is unsafe and needs replacement";
    } else if (goodWords(text)) {
      priority = "green";
      var pluralTire = /\btires\b/i.test(where);
      customerText = "The " + where.toLowerCase() + (pluralTire ? " look fine." : " looks fine.") + " No tire work today.";
      sms = "the " + where.toLowerCase() + (pluralTire ? " look fine" : " looks fine");
    } else if (/\bcupp|feather|wear|uneven/i.test(text)) {
      priority = "yellow";
      customerText = "The " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "are" : "is") + " wearing unevenly. Recommend an alignment check and a plan for replacement if the tread is already low.";
      sms = "the " + where.toLowerCase() + " " + (/\btires\b/i.test(where) ? "are" : "is") + " wearing unevenly";
    } else {
      priority = "yellow";
      customerText = "The technician flagged the " + where.toLowerCase() + ". Recommend confirming tread depth with the customer before selling a tire.";
      sms = "the " + where.toLowerCase() + " was flagged on the inspection";
    }
    var count = pos === "All four" ? 4 : pos === "Front" || pos === "Rear" || /\btires\b/i.test(text) ? 2 : 1;
    return makeLine({
      system: "Tires",
      title: where,
      customerText: customerText,
      smsHook: sms,
      priority: priority,
      parts: 168 * count,
      laborHours: 0.4 * count,
      photo: "tire"
    });
  }

  function matchBattery(text) {
    if (!/\bbatter(?:y|ies)\b/i.test(text)) return null;
    var volts = findVolts(text);
    var priority;
    var customerText;
    var sms;
    if (/\bdead|failed|won't start|wont start|no crank|replace/i.test(text) || (volts != null && volts < 12.2)) {
      priority = "red";
      customerText = volts != null
        ? "The battery tested at " + num(volts) + " volts. A healthy battery at rest is about 12.6 volts. This one is weak and may leave you stranded. Recommend replacement."
        : "The battery failed its test. Recommend replacement before the car is stranded.";
      sms = volts != null ? "the battery tested at " + num(volts) + " volts (healthy is about 12.6)" : "the battery failed its test";
    } else if (/\bweak|marginal|borderline/i.test(text) || (volts != null && volts < 12.5)) {
      priority = "yellow";
      customerText = volts != null
        ? "The battery tested at " + num(volts) + " volts. A healthy battery at rest is about 12.6 volts. It still starts the car, but it is getting weak. Recommend planning a replacement."
        : "The battery tested weak. It still works, but recommend planning a replacement.";
      sms = volts != null ? "the battery is getting weak at " + num(volts) + " volts" : "the battery tested weak";
    } else if (volts != null || goodWords(text) || /\bpass/i.test(text)) {
      priority = "green";
      customerText = volts != null
        ? "The battery tested at " + num(volts) + " volts, which is healthy (about 12.6 volts at rest). No battery work today."
        : "The battery tested fine. No battery work today.";
      sms = "the battery tested healthy";
    } else {
      priority = "yellow";
      customerText = "The technician noted the battery. Recommend a voltage test so the customer has a number, not a guess.";
      sms = "the battery needs a voltage test";
    }
    return makeLine({
      system: "Electrical",
      title: "Battery",
      customerText: customerText,
      smsHook: sms,
      priority: priority,
      parts: 189,
      laborHours: 0.4,
      photo: "battery"
    });
  }

  function matchWipers(text) {
    if (!/\bwipers?\b|\bblades?\b/i.test(text)) return null;
    if (/\bonly\b/i.test(text) && /\bgood|ok/i.test(text)) {
      /* fall through */
    }
    if (goodWords(text) && !/\bstreak|chat|torn|skip|smear|worn/i.test(text)) {
      return makeLine({
        system: "Visibility",
        title: "Wiper blades",
        customerText: "The wiper blades clear the glass. No wiper work today.",
        smsHook: "the wiper blades are fine",
        priority: "green",
        photo: "wipers"
      });
    }
    return makeLine({
      system: "Visibility",
      title: "Wiper blades",
      customerText: "The wiper blades are streaking. They are a small job, and they matter the next time it rains. Recommend replacing the blades.",
      smsHook: "the wiper blades are streaking",
      priority: "yellow",
      parts: 32,
      laborHours: 0.2,
      photo: "wipers"
    });
  }

  function matchOil(text) {
    if (!/\boil\b/i.test(text)) return null;
    if (/\bfilter\b/i.test(text) && !/\bleak|seep|drip|change|service/i.test(text)) return null;
    var leak = /\bleak|seep|damp|drip|weep/i.test(text);
    var heavy = /\bheavy|active|dripping|puddle|bad/i.test(text);
    if (leak) {
      var where = "the engine";
      if (/valve\s*cover/i.test(text)) where = "the valve cover";
      else if (/oil\s*pan|pan gasket/i.test(text)) where = "the oil pan";
      else if (/timing\s*cover/i.test(text)) where = "the timing cover";
      else if (/rear\s*main/i.test(text)) where = "the rear main seal";
      else if (/front\s*main|crank/i.test(text)) where = "the front crank seal";
      var priority = heavy ? "red" : "yellow";
      var customerText = heavy
        ? "There is an active oil leak at " + where + ". Recommend repairing it soon so the engine does not run low on oil, and so the leak does not reach the exhaust."
        : "There is a moderate oil leak at " + where + ". It is not an emergency today, but the gasket should be replaced before the leak grows or leaves the engine low on oil.";
      return makeLine({
        system: "Engine",
        title: "Oil leak" + (where === "the engine" ? "" : " at " + where.replace(/^the /, "the ")),
        customerText: customerText,
        smsHook: (heavy ? "an active" : "a moderate") + " oil leak at " + where,
        priority: priority,
        parts: /valve\s*cover/i.test(text) ? 48 : 70,
        laborHours: /rear\s*main/i.test(text) ? 6 : /valve\s*cover/i.test(text) ? 1.6 : 2,
        photo: "leak"
      });
    }
    if (/\bchange|service|due|interval|dirty/i.test(text) || /\bdue\b/i.test(text)) {
      return makeLine({
        system: "Engine",
        title: "Oil and filter service",
        customerText: "The oil service is due. Fresh oil is the cheapest way to keep the engine healthy. Recommend changing the oil and filter on this visit.",
        smsHook: "the oil and filter service is due",
        priority: "yellow",
        parts: 48,
        laborHours: 0.5,
        photo: null
      });
    }
    if (/\blow|level/i.test(text)) {
      return makeLine({
        system: "Engine",
        title: "Engine oil level",
        customerText: "The engine oil is low. Recommend topping it up today and finding out whether it was a leak or just consumption.",
        smsHook: "the engine oil is low",
        priority: "yellow",
        parts: 14,
        laborHours: 0.2,
        photo: "leak"
      });
    }
    if (goodWords(text)) {
      return makeLine({
        system: "Engine",
        title: "Engine oil",
        customerText: "The oil level and condition look fine. No oil service is due from this note.",
        smsHook: "the engine oil looks fine",
        priority: "green",
        photo: null
      });
    }
    return null;
  }

  function matchCoolant(text) {
    if (!/\bcoolant\b|\bantifreeze\b/i.test(text)) return null;
    if (/\bleak|drip/i.test(text)) {
      return makeLine({
        system: "Cooling",
        title: "Coolant leak",
        customerText: "There is a coolant leak. Low coolant overheats an engine quickly. Recommend finding the leak and repairing it before a long drive.",
        smsHook: "there is a coolant leak",
        priority: "red",
        parts: 40,
        laborHours: 1.2,
        photo: null
      });
    }
    if (/\blow|empty|needs|top/i.test(text)) {
      return makeLine({
        system: "Cooling",
        title: "Coolant level",
        customerText: "The coolant is low. Recommend topping it up and a pressure test, so we know whether it was a one-time top-off or a leak.",
        smsHook: "the coolant is low",
        priority: "yellow",
        parts: 22,
        laborHours: 0.6,
        photo: null
      });
    }
    if (goodWords(text)) {
      return makeLine({
        system: "Cooling",
        title: "Coolant",
        customerText: "The coolant level and condition look fine.",
        smsHook: "the coolant looks fine",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Cooling",
      title: "Coolant",
      customerText: "The technician noted the coolant. Recommend a level check and a quick look for dried residue around the hoses.",
      smsHook: "the coolant needs a closer look",
      priority: "yellow",
      parts: 0,
      laborHours: 0.4,
      photo: null
    });
  }

  function matchBelt(text) {
    if (!/\bbelts?\b|\bserpentine\b/i.test(text)) return null;
    if (/\btire|timing belt/i.test(text) && !/\bserpentine\b/i.test(text) && /\btiming belt/i.test(text)) {
      return makeLine({
        system: "Engine",
        title: "Timing belt",
        customerText: "The timing belt is due or looks aged. If it breaks, the engine can bend valves. Recommend replacement on a scheduled visit, not after it snaps.",
        smsHook: "the timing belt needs replacement",
        priority: "red",
        parts: 180,
        laborHours: 4.5,
        photo: null
      });
    }
    if (goodWords(text) && !/\bcrack|fray|glaz|chirp|squeal|torn/i.test(text)) {
      return makeLine({
        system: "Engine",
        title: "Serpentine belt",
        customerText: "The serpentine belt looks fine. No belt work today.",
        smsHook: "the serpentine belt looks fine",
        priority: "green",
        photo: null
      });
    }
    var bad = /\btorn|separat|missing rib|about to/i.test(text);
    return makeLine({
      system: "Engine",
      title: "Serpentine belt",
      customerText: bad
        ? "The serpentine belt is badly cracked or torn. If it snaps, you lose the alternator, power steering, and water pump together. Recommend replacing it now."
        : "The serpentine belt is cracked. It still drives the accessories, but cracks are how a belt starts to go. Recommend replacing it soon.",
      smsHook: bad ? "the serpentine belt is badly cracked" : "the serpentine belt is cracked",
      priority: bad ? "red" : "yellow",
      parts: 54,
      laborHours: 0.8,
      photo: null
    });
  }

  function matchPlugs(text) {
    if (!/\bspark\s*plugs?\b|\bplugs\b/i.test(text)) return null;
    if (/\bdrain plug|oil plug|filler/i.test(text)) return null;
    var misfire = /\bmisfire|rough|shaking/i.test(text);
    if (goodWords(text) && !misfire) {
      return makeLine({
        system: "Engine",
        title: "Spark plugs",
        customerText: "The spark plugs are in good shape for the mileage noted. No plug work today.",
        smsHook: "the spark plugs look fine",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Engine",
      title: "Spark plugs",
      customerText: misfire
        ? "The engine is misfiring, and worn spark plugs are a likely cause. Recommend replacing the plugs and rechecking."
        : "The spark plugs are due. Worn plugs waste fuel and make cold starts harder. Recommend replacing them.",
      smsHook: misfire ? "the engine is misfiring and the plugs should be replaced" : "the spark plugs are due",
      priority: misfire ? "red" : "yellow",
      parts: 72,
      laborHours: 1.1,
      photo: null
    });
  }

  function matchAlignment(text) {
    if (!/\balignment\b/i.test(text) && !/\bpulls?\s+(?:left|right)\b/i.test(text)) return null;
    if (goodWords(text) && !/\boff|pull|need|out|wear/i.test(text)) {
      return makeLine({
        system: "Steering",
        title: "Wheel alignment",
        customerText: "The alignment checked out. No alignment work today.",
        smsHook: "the alignment checked out",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Steering",
      title: "Wheel alignment",
      customerText: "The alignment is off" + (/\bpulls?\s+right/i.test(text) ? " and the vehicle pulls right" : /\bpulls?\s+left/i.test(text) ? " and the vehicle pulls left" : "") + ". An off alignment scrubs tires and makes the car drift. Recommend a four-wheel alignment.",
      smsHook: "the wheel alignment is off",
      priority: "yellow",
      parts: 0,
      laborHours: 1.2,
      photo: null
    });
  }

  function matchSuspension(text, pos) {
    if (!/\bshocks?\b|\bstruts?\b/i.test(text)) return null;
    var where = named(pos, /\bstruts?\b/i.test(text) ? "strut" : "shock");
    if (goodWords(text) && !/\bleak|bounce|worn|weak|noise/i.test(text)) {
      return makeLine({
        system: "Suspension",
        title: where,
        customerText: "The " + where.toLowerCase() + " is dry and controls the wheel. No suspension work from this note.",
        smsHook: "the " + where.toLowerCase() + " looks fine",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Suspension",
      title: where,
      customerText: "The " + where.toLowerCase() + " is leaking or worn. The tire can bounce instead of staying on the road. Recommend replacement.",
      smsHook: "the " + where.toLowerCase() + " is worn or leaking",
      priority: "yellow",
      parts: 220,
      laborHours: 1.6,
      photo: null
    });
  }

  function matchBall(text, pos) {
    if (!/\bball\s*joints?\b/i.test(text)) return null;
    var where = named(pos, "ball joint");
    var loose = /\bplay|loose|worn|separat/i.test(text);
    return makeLine({
      system: "Suspension",
      title: where,
      customerText: loose
        ? "The " + where.toLowerCase() + " has play. A loose ball joint can separate and leave you without steering at that wheel. Recommend replacement now."
        : "The " + where.toLowerCase() + " was flagged. Recommend a load test so we know whether it is a boot or a joint with play.",
      smsHook: loose ? "the " + where.toLowerCase() + " has play and should be replaced" : "the " + where.toLowerCase() + " needs a load test",
      priority: loose ? "red" : "yellow",
      parts: 140,
      laborHours: 1.8,
      photo: null
    });
  }

  function matchCv(text, pos) {
    if (!/\bcv\b|axle boot/i.test(text)) return null;
    var where = named(pos, "CV axle");
    var clicking = /\bclick/i.test(text);
    return makeLine({
      system: "Drivetrain",
      title: where,
      customerText: clicking
        ? "The " + where.toLowerCase() + " clicks on turns, which means the joint is worn. Recommend replacing the axle before it fails in an intersection."
        : "The " + where.toLowerCase() + " boot is torn, so the grease gets out and grit gets in. Recommend replacing the boot or the axle before the joint wears out.",
      smsHook: clicking ? "the " + where.toLowerCase() + " clicks on turns" : "the " + where.toLowerCase() + " boot is torn",
      priority: clicking ? "red" : "yellow",
      parts: 186,
      laborHours: 1.5,
      photo: null
    });
  }

  function matchBrakeFluid(text) {
    if (!/\bbrake fluid\b/i.test(text)) return null;
    if (/\blow|empty/i.test(text)) {
      return makeLine({
        system: "Brakes",
        title: "Brake fluid level",
        customerText: "The brake fluid is low. That usually means the pads are very worn, or there is a leak. Recommend inspecting the system before the vehicle leaves.",
        smsHook: "the brake fluid is low",
        priority: "red",
        parts: 18,
        laborHours: 0.8,
        photo: null
      });
    }
    if (goodWords(text) && !/\bdark|dirty|moisture|due/i.test(text)) {
      return makeLine({
        system: "Brakes",
        title: "Brake fluid",
        customerText: "The brake fluid looks clean and the level is fine.",
        smsHook: "the brake fluid looks fine",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Brakes",
      title: "Brake fluid exchange",
      customerText: "The brake fluid is dark or due for service. Old fluid holds moisture, which rusts the lines from the inside and softens the pedal. Recommend a fluid exchange.",
      smsHook: "the brake fluid is due for replacement",
      priority: "yellow",
      parts: 18,
      laborHours: 0.6,
      photo: null
    });
  }

  function matchCel(text) {
    if (!/\bcel\b|check engine|engine light|\bmil\b/i.test(text)) return null;
    if (/\boff|out\b/i.test(text) && !/\bon\b/i.test(text)) {
      return makeLine({
        system: "Engine",
        title: "Check engine light",
        customerText: "The check engine light is off. No diagnostic is needed from this note.",
        smsHook: "the check engine light is off",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Engine",
      title: "Check engine light",
      customerText: "The check engine light is on. The light only says a system failed a test — it does not name the part. Recommend a diagnostic scan before replacing anything.",
      smsHook: "the check engine light is on and needs a diagnostic",
      priority: "yellow",
      parts: 0,
      laborHours: 1,
      photo: null
    });
  }

  function matchAc(text) {
    if (!/\ba\/c\b|\bair conditioning\b|\bac\b/i.test(text)) return null;
    if (/\bgood|cold|ok|fine/i.test(text) && !/\bwarm|not cold|weak|leak/i.test(text)) {
      return makeLine({
        system: "Climate",
        title: "Air conditioning",
        customerText: "The air conditioning blows cold. No A/C work today.",
        smsHook: "the air conditioning blows cold",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Climate",
      title: "Air conditioning",
      customerText: "The air conditioning is not cooling properly. Recommend a leak test and a recharge only if the system holds pressure.",
      smsHook: "the air conditioning is not cooling properly",
      priority: "yellow",
      parts: 0,
      laborHours: 1,
      photo: null
    });
  }

  function matchTrans(text) {
    if (!/\btransmission\b|\btrans\b|\bgearbox\b/i.test(text)) return null;
    var slip = /\bslip|flare|harsh|shudder|no move/i.test(text);
    if (!slip && (/\bfluid\b/i.test(text) || /\bdark|burnt|service|due/i.test(text))) {
      return makeLine({
        system: "Drivetrain",
        title: "Transmission fluid",
        customerText: "The transmission fluid is dark or due. Recommend a fluid service. This is maintenance, not a rebuild.",
        smsHook: "the transmission fluid is due for service",
        priority: "yellow",
        parts: 89,
        laborHours: 0.6,
        photo: null
      });
    }
    if (goodWords(text)) {
      return makeLine({
        system: "Drivetrain",
        title: "Transmission",
        customerText: "The transmission shifts normally from this note. No transmission work today.",
        smsHook: "the transmission shifts normally",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Drivetrain",
      title: "Transmission concern",
      customerText: slip
        ? "The transmission is slipping or shifting harshly. Recommend a diagnostic before any parts are sold, so the quote matches the failure."
        : "The technician noted the transmission. Recommend a road test and a fluid check before writing a repair.",
      smsHook: slip ? "the transmission is slipping or shifting harshly" : "the transmission needs a diagnostic",
      priority: slip ? "red" : "yellow",
      parts: 0,
      laborHours: 1,
      photo: null
    });
  }

  function matchBearing(text, pos) {
    if (!/\bbearings?\b/i.test(text)) return null;
    if (/\bengine|rod|main bearing/i.test(text)) return null;
    var where = named(pos, "wheel bearing");
    var loud = /\bhowl|growl|roar|play|loose|noise/i.test(text);
    return makeLine({
      system: "Suspension",
      title: where,
      customerText: loud
        ? "The " + where.toLowerCase() + " is noisy or has play. A failing bearing gets hot and, if it lets go, the wheel can loosen. Recommend replacement."
        : "The technician flagged the " + where.toLowerCase() + ". Recommend a road test to confirm the noise before selling the part.",
      smsHook: "the " + where.toLowerCase() + " needs replacement",
      priority: loud ? "red" : "yellow",
      parts: 164,
      laborHours: 1.7,
      photo: null
    });
  }

  function matchExhaust(text) {
    if (!/\bexhaust\b|\bmuffler\b/i.test(text)) return null;
    if (goodWords(text) && !/\bleak|hole|loud|rust/i.test(text)) {
      return makeLine({
        system: "Exhaust",
        title: "Exhaust",
        customerText: "The exhaust is quiet and sealed. No exhaust work today.",
        smsHook: "the exhaust is sealed",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Exhaust",
      title: "Exhaust",
      customerText: "The exhaust has a leak or a hole. That can let fumes under the car and will fail a visual inspection. Recommend repair.",
      smsHook: "the exhaust has a leak or a hole",
      priority: "yellow",
      parts: 240,
      laborHours: 1.2,
      photo: null
    });
  }

  function matchBulb(text, pos) {
    if (!/\bbulbs?\b|\bheadlights?\b|\btaillights?\b|\bbrake lights?\b|\bturn signal/i.test(text)) return null;
    var brake = /\bbrake lights?\b/i.test(text);
    var where = brake ? "Brake light" : /\bheadlights?\b/i.test(text) ? named(pos, "headlight") : /\btaillights?\b/i.test(text) ? named(pos, "taillight") : named(pos, "bulb");
    if (goodWords(text) && !/\bout|dim|inop|broken/i.test(text)) {
      return makeLine({
        system: "Visibility",
        title: where,
        customerText: "The " + where.toLowerCase() + " works. No bulb work today.",
        smsHook: "the " + where.toLowerCase() + " works",
        priority: "green",
        photo: null
      });
    }
    return makeLine({
      system: "Visibility",
      title: where,
      customerText: brake
        ? "A brake light is out. Drivers behind you cannot see you slow down. Recommend replacing the bulb now."
        : "The " + where.toLowerCase() + " is out or dim. Recommend replacing the bulb.",
      smsHook: brake ? "a brake light is out" : "the " + where.toLowerCase() + " is out",
      priority: brake ? "red" : "yellow",
      parts: 22,
      laborHours: 0.3,
      photo: null
    });
  }

  function matchBrakesGeneric(text, pos) {
    if (!/\bbrakes?\b/i.test(text)) return null;
    if (/\bpads?\b|\brotors?\b|\bfluid\b|\blight\b/i.test(text)) return null;
    var where = named(pos, "brakes");
    if (/\bgrind|metal|puls|soft pedal|to the floor/i.test(text)) {
      return makeLine({
        system: "Brakes",
        title: where,
        customerText: "The " + where.toLowerCase() + " are grinding or the pedal feels wrong. Recommend inspecting pads and rotors before the vehicle is driven far.",
        smsHook: "the " + where.toLowerCase() + " need a safety inspection",
        priority: "red",
        parts: 148,
        laborHours: 1.2,
        photo: "pads"
      });
    }
    if (goodWords(text)) {
      return makeLine({
        system: "Brakes",
        title: where,
        customerText: "The " + where.toLowerCase() + " checked out. No brake work today.",
        smsHook: "the " + where.toLowerCase() + " checked out",
        priority: "green",
        photo: "pads"
      });
    }
    return makeLine({
      system: "Brakes",
      title: where,
      customerText: "The technician flagged the " + where.toLowerCase() + ". Recommend measuring the pads and rotors so the quote is specific.",
      smsHook: "the " + where.toLowerCase() + " were flagged on the inspection",
      priority: "yellow",
      parts: 148,
      laborHours: 1.2,
      photo: "pads"
    });
  }

  function matchGeneric(text) {
    if (text.length < 4) return null;
    if (isVehicleHeader(text)) return null;
    var pretty = text.charAt(0).toUpperCase() + text.slice(1);
    return makeLine({
      system: "Notes",
      title: pretty.length > 48 ? pretty.slice(0, 45) + "…" : pretty,
      customerText: "Technician noted: \"" + text + ".\" Edit this into plain English before a customer sees it. The simulator did not recognize a standard inspection item.",
      smsHook: "an item from the inspection that still needs a plain-English rewrite",
      priority: "yellow",
      parts: 0,
      laborHours: 0.5,
      photo: null,
      source: "simulator"
    });
  }

  function positional(matcher, text, explicit, carry) {
    return matcher(text, explicit || carry);
  }

  function interpret(text, explicit, carry) {
    return (
      matchBrakeFluid(text) ||
      matchPads(text, explicit || carry) ||
      matchRotor(text, explicit || carry) ||
      matchCabin(text) ||
      matchAir(text) ||
      positional(matchTire, text, explicit, carry) ||
      matchBattery(text) ||
      matchWipers(text) ||
      matchOil(text) ||
      matchCoolant(text) ||
      matchBelt(text) ||
      matchPlugs(text) ||
      matchAlignment(text) ||
      positional(matchSuspension, text, explicit, carry) ||
      positional(matchBall, text, explicit, carry) ||
      positional(matchCv, text, explicit, carry) ||
      matchCel(text) ||
      matchAc(text) ||
      matchTrans(text) ||
      positional(matchBearing, text, explicit, carry) ||
      matchExhaust(text) ||
      positional(matchBulb, text, explicit, carry) ||
      matchBrakesGeneric(text, explicit || carry) ||
      matchGeneric(text)
    );
  }

  function parseNotes(raw) {
    var carry = null;
    var lines = [];
    var seen = {};
    clausesFrom(raw).forEach(function (clause) {
      if (isVehicleHeader(clause)) return;
      var explicit = detectPosition(clause);
      if (explicit) carry = explicit;
      var line = interpret(clause, explicit, carry);
      if (!line) return;
      var key = line.title + "|" + line.priority + "|" + line.customerText;
      if (seen[key]) return;
      seen[key] = true;
      lines.push(line);
    });
    return lines;
  }

  function lineAmounts(line, shop) {
    var parts = round2(line.parts);
    var labor = round2((Number(line.laborHours) || 0) * (Number(shop.laborRate) || 0));
    if (line.priority === "green") {
      return { parts: 0, labor: 0, total: 0 };
    }
    return { parts: parts, labor: labor, total: round2(parts + labor) };
  }

  function sumLines(lines, shop) {
    var parts = 0;
    var labor = 0;
    lines.forEach(function (line) {
      var amounts = lineAmounts(line, shop);
      parts += amounts.parts;
      labor += amounts.labor;
    });
    var sub = round2(parts + labor);
    var tax = round2(sub * ((Number(shop.taxRate) || 0) / 100));
    return {
      parts: round2(parts),
      labor: round2(labor),
      sub: sub,
      tax: tax,
      total: round2(sub + tax),
      count: lines.length
    };
  }

  function billable(lines) {
    return (lines || []).filter(function (line) {
      return line.priority !== "green";
    });
  }

  function quoteLines(order) {
    return billable(order.lines).filter(function (line) {
      return line.decision !== "declined";
    });
  }

  function approvedLines(order) {
    return billable(order.lines).filter(function (line) {
      return line.decision === "approved";
    });
  }

  function declinedLines(order) {
    return billable(order.lines).filter(function (line) {
      return line.decision === "declined";
    });
  }

  function deriveStatus(order) {
    var items = billable(order.lines);
    if (!order.lines || !order.lines.length) return "draft";
    if (!items.length) return "all-clear";
    if (!order.sentToCustomer) return "draft";
    var pending = items.filter(function (line) { return !line.decision; });
    var approved = items.filter(function (line) { return line.decision === "approved"; });
    var declined = items.filter(function (line) { return line.decision === "declined"; });
    if (pending.length) return "awaiting";
    if (approved.length && declined.length) return "partial";
    if (approved.length) return "approved";
    return "declined";
  }

  var STATUS_LABEL = {
    draft: "Draft",
    awaiting: "Awaiting customer",
    partial: "Partially approved",
    approved: "Approved",
    declined: "Declined",
    "all-clear": "All clear"
  };

  function statusLabel(status) {
    return STATUS_LABEL[status] || status;
  }

  function priorityMeta(priority) {
    if (priority === "red") return { label: "Now", word: "Now", hint: "Safety, or it can leave them stranded" };
    if (priority === "green") return { label: "Good", word: "Good", hint: "No work needed" };
    return { label: "Soon", word: "Soon", hint: "Plan this visit or the next one" };
  }

  function vehicleLabel(vehicle) {
    if (!vehicle) return "Vehicle";
    var bits = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean);
    return bits.join(" ") || "Vehicle";
  }

  function firstName(customer) {
    var name = customer && customer.name ? customer.name.trim() : "";
    if (!name) return "there";
    return name.split(/\s+/)[0];
  }

  function draftMessage(shop, order, line, day) {
    var tone = shop.tone || "neighborly";
    var who = firstName(order.customer);
    var vehicle = vehicleLabel(order.vehicle);
    var hookText = line.smsHook || line.title;
    var phone = shop.phone || "";
    var shopName = shop.name || "the shop";
    var advisor = shop.advisor || "the service desk";
    var phoneBit = phone ? " Call " + phone + "." : "";
    var phoneOr = phone ? ", or call " + phone + "." : ".";

    if (tone === "straight") {
      var lead = day === 30 ? "About a month later. " : day === 90 ? "90-day note. " : "";
      return (
        who + ", " + shopName + ". " + lead + "Open item on your " + vehicle + ": " +
        hookText + "." + phoneBit
      );
    }
    if (tone === "formal") {
      var when = day === 7 ? "Following up on the recent inspection." : day === 30 ? "About a month has passed since the inspection." : "This is the 90-day note on deferred work.";
      return (
        "Dear " + who + ", " + shopName + " is writing about deferred work on your " + vehicle + ". " +
        when + " Our inspection found that " + hookText + ". Please call " + (phone || "the shop") + " to reserve a bay."
      );
    }
    if (day === 30) {
      return (
        "Hi " + who + ", " + advisor.split(" ")[0] + " at " + shopName + ". It's been about a month since we flagged this on your " +
        vehicle + ": " + hookText + ". Waiting often turns a smaller job into a larger one. Reply YES and we'll hold a bay" + phoneOr
      );
    }
    if (day === 90) {
      return (
        "Hi " + who + " — " + shopName + ", checking in before your next visit. Still open on your " + vehicle + ": " +
        hookText + ". Reply YES to add it to the next visit" + phoneOr
      );
    }
    return (
      "Hi " + who + " — it's " + advisor.split(" ")[0] + " at " + shopName + ". Quick note on your " + vehicle + ": " +
      hookText + ". You asked us to hold off. Want a bay this week? Reply YES" + phoneOr
    );
  }

  function followupDue(line, day) {
    if (!line.declinedAt) return null;
    var date = new Date(line.declinedAt);
    if (isNaN(date.getTime())) return null;
    date.setDate(date.getDate() + Number(day));
    return date;
  }

  function quoteTotals(order, shop) {
    return sumLines(quoteLines(order), shop);
  }

  function approvedTotals(order, shop) {
    return sumLines(approvedLines(order), shop);
  }

  function recommendedTotals(order, shop) {
    return sumLines(billable(order.lines), shop);
  }

  function manualLine() {
    return makeLine({
      system: "Other",
      title: "Additional recommendation",
      customerText: "Describe what you found, in the words you would use with the customer standing at the counter.",
      smsHook: "an additional item from the inspection",
      priority: "yellow",
      parts: 0,
      laborHours: 0.5,
      photo: null,
      source: "manual"
    });
  }

  root.BayEngine = {
    FOLLOWUP_DAYS: FOLLOWUP_DAYS,
    SAMPLE_NOTES: SAMPLE_NOTES,
    parseNotes: parseNotes,
    money: money,
    round2: round2,
    num: num,
    uid: uid,
    esc: esc,
    makeLine: makeLine,
    blankFollowups: blankFollowups,
    lineAmounts: lineAmounts,
    quoteTotals: quoteTotals,
    approvedTotals: approvedTotals,
    recommendedTotals: recommendedTotals,
    billable: billable,
    declinedLines: declinedLines,
    deriveStatus: deriveStatus,
    statusLabel: statusLabel,
    priorityMeta: priorityMeta,
    vehicleLabel: vehicleLabel,
    firstName: firstName,
    draftMessage: draftMessage,
    followupDue: followupDue,
    manualLine: manualLine
  };
})(typeof window !== "undefined" ? window : globalThis);
