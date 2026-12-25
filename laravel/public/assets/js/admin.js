(function () {
  'use strict';

  /* Translation tabs: buttons [data-tab-target] toggle panels [data-tab-panel="fa|en|ar"] */
  document.querySelectorAll('[data-tabs]').forEach(function (group) {
    var buttons = group.querySelectorAll('[data-tab-target]');
    var panels = document.querySelectorAll('[data-tab-panel]');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-tab-target');
        buttons.forEach(function (b) { b.classList.toggle('active', b === btn); });
        document.querySelectorAll('.tab-panel').forEach(function (panel) {
          panel.classList.toggle('active', panel.getAttribute('data-tab-panel') === target);
        });
      });
    });
  });

  /* Confirm dialogs: forms with data-confirm */
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (!window.confirm(form.getAttribute('data-confirm') || 'Are you sure?')) {
        e.preventDefault();
      }
    });
  });

  /* Grants editor: add/remove rows, fill from preset select */
  var grantsWrap = document.getElementById('grants-rows');
  if (grantsWrap) {
    var template = grantsWrap.querySelector('[data-grant-template]');
    var addBtn = document.getElementById('grant-add');
    if (addBtn && template) {
      addBtn.addEventListener('click', function () {
        var clone = template.content.firstElementChild.cloneNode(true);
        grantsWrap.appendChild(clone);
      });
    }
    grantsWrap.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-grant-remove]');
      if (btn) {
        var row = btn.closest('.grant-row');
        if (row) row.remove();
      }
    });
    var presetSelect = document.getElementById('grant-preset');
    if (presetSelect) {
      presetSelect.addEventListener('change', function () {
        var presets = {};
        try { presets = JSON.parse(document.getElementById('grant-presets-data').textContent); } catch (err) { presets = {}; }
        var chosen = presets[presetSelect.value] || [];
        // clear existing rows (except template)
        grantsWrap.querySelectorAll('.grant-row:not([data-grant-template-row])').forEach(function (r) { r.remove(); });
        chosen.forEach(function (perm) {
          var parts = perm.split(':');
          var clone = template.content.firstElementChild.cloneNode(true);
          var resource = clone.querySelector('[data-grant-resource]');
          var action = clone.querySelector('[data-grant-action]');
          if (resource) resource.value = parts[0] || '';
          if (action) action.value = parts[1] || '';
          grantsWrap.appendChild(clone);
        });
      });
    }
  }

  /* File input label */
  document.querySelectorAll('input[type="file"][data-file-label]').forEach(function (input) {
    input.addEventListener('change', function () {
      var label = document.querySelector(input.getAttribute('data-file-label'));
      if (label && input.files && input.files[0]) {
        label.textContent = input.files[0].name;
      }
    });
  });
})();
