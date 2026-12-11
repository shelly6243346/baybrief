/* Demo state for Maple Street Auto. localStorage when the browser allows it. */
(function (root) {
  "use strict";

  var KEY = "baybrief.demo.v1";
  var engine = root.BayEngine;

  function daysAgo(days) {
    var date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(9, 30, 0, 0);
    return date.toISOString();
  }

  function defaultShop() {
    return {
      name: "Maple Street Auto",
      advisor: "Sam Rivera",
      tech: "Alex Kim",
      phone: "(503) 555-0148",
      address: "418 Maple Street, Portland, OR",
      laborRate: 155,
      taxRate: 0,
      tone: "neighborly",
      sample: true
    };
  }

  function applyDecisions(lines, decisions) {
    lines.forEach(function (line, index) {
      var decision = decisions[index];
      if (!decision || line.priority === "green") return;
      line.decision = decision.decision;
      if (decision.decision) {
        line.decidedAt = daysAgo(decision.daysAgo || 0);
      }
      if (decision.decision === "declined") {
        line.declinedAt = line.decidedAt;
      }
      line.followups = engine.blankFollowups();
    });
    return lines;
  }

  function buildOrder(partial, decisions) {
    var lines = engine.parseNotes(partial.techNotes).map(function (line, index) {
      line.id = partial.id + "-" + (index + 1);
      return line;
    });
    if (decisions) applyDecisions(lines, decisions);
    return {
      id: partial.id,
      openedAt: partial.openedAt,
      sentToCustomer: partial.sentToCustomer !== false,
      sample: true,
      advisor: partial.advisor || "Sam Rivera",
      tech: partial.tech || "Alex Kim",
      customer: partial.customer,
      vehicle: partial.vehicle,
      techNotes: partial.techNotes,
      lines: partial.keepEmpty ? [] : lines
    };
  }

  function seed() {
    var shop = defaultShop();
    var orders = [
      buildOrder({
        id: "RO-1850",
        openedAt: daysAgo(0),
        sentToCustomer: false,
        keepEmpty: true,
        techNotes: "RF pad 5mm\nCoolant low\nSerpentine belt cracked",
        customer: {
          name: "Morgan Ellis",
          phone: "(503) 555-0172",
          email: "morgan.ellis@example.com"
        },
        vehicle: { year: "2013", make: "Chevrolet", model: "Equinox", mileage: "128440", plate: "MPL 850" }
      }),
      buildOrder(
        {
          id: "RO-1842",
          openedAt: daysAgo(1),
          sentToCustomer: true,
          techNotes: "LF pad 3mm, rotor scored, cab filter dirty",
          customer: {
            name: "Jordan Hale",
            phone: "(503) 555-0194",
            email: "jordan.hale@example.com"
          },
          vehicle: { year: "2018", make: "Honda", model: "CR-V", mileage: "94210", plate: "MPL 184" }
        },
        [{ decision: null }, { decision: null }, { decision: null }]
      ),
      buildOrder(
        {
          id: "RO-1836",
          openedAt: daysAgo(12),
          sentToCustomer: true,
          techNotes: "Front pads 2mm\nRear tires 4/32\nBattery 12.6v",
          customer: {
            name: "Priya Shah",
            phone: "(503) 555-0160",
            email: "priya.shah@example.com"
          },
          vehicle: { year: "2016", make: "Toyota", model: "RAV4", mileage: "111032", plate: "MPL 836" }
        },
        [
          { decision: "approved", daysAgo: 12 },
          { decision: "declined", daysAgo: 12 },
          { decision: null }
        ]
      ),
      buildOrder(
        {
          id: "RO-1821",
          openedAt: daysAgo(6),
          sentToCustomer: true,
          techNotes: "Oil leak at valve cover, moderate\nWipers streaking\nEngine air filter clean",
          customer: {
            name: "Chris Nguyen",
            phone: "(503) 555-0119",
            email: "chris.nguyen@example.com"
          },
          vehicle: { year: "2021", make: "Ford", model: "F-150", mileage: "54880", plate: "MPL 221" }
        },
        [
          { decision: "approved", daysAgo: 5 },
          { decision: "approved", daysAgo: 5 },
          { decision: null }
        ]
      ),
      buildOrder(
        {
          id: "RO-1814",
          openedAt: daysAgo(40),
          sentToCustomer: true,
          techNotes: "RR tire 3/32, nail in tread\nAlignment off, pulls right",
          customer: {
            name: "Elena Vasquez",
            phone: "(503) 555-0188",
            email: "elena.vasquez@example.com"
          },
          vehicle: { year: "2014", make: "Subaru", model: "Outback", mileage: "156200", plate: "MPL 414" }
        },
        [
          { decision: "declined", daysAgo: 40 },
          { decision: "declined", daysAgo: 40 }
        ]
      ),
      buildOrder(
        {
          id: "RO-1798",
          openedAt: daysAgo(100),
          sentToCustomer: true,
          techNotes: "Rear pads 4mm",
          customer: {
            name: "Andre Williams",
            phone: "(503) 555-0133",
            email: "andre.williams@example.com"
          },
          vehicle: { year: "2019", make: "Mazda", model: "CX-5", mileage: "87340", plate: "MPL 798" }
        },
        [{ decision: "declined", daysAgo: 100 }]
      )
    ];

    return {
      version: 1,
      sample: true,
      shop: shop,
      orders: orders
    };
  }

  var memory = null;
  var memoryOnly = false;

  function persist(state) {
    memory = state;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      memoryOnly = false;
    } catch (err) {
      memoryOnly = true;
    }
    return state;
  }

  function load() {
    if (memory) return memory;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.shop && Array.isArray(parsed.orders)) {
          memory = parsed;
          return memory;
        }
      }
    } catch (err) {
      memoryOnly = true;
    }
    return persist(seed());
  }

  function reset() {
    try {
      localStorage.removeItem(KEY);
    } catch (err) {
      memoryOnly = true;
    }
    memory = null;
    return persist(seed());
  }

  function save(state) {
    return persist(state);
  }

  root.BayStore = {
    KEY: KEY,
    load: load,
    save: save,
    reset: reset,
    seed: seed,
    defaultShop: defaultShop,
    isMemoryOnly: function () {
      return memoryOnly;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
