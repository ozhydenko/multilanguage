// Multilingual HTML support: implementation by OpenAI Codex (Astra).
// https://github.com/ozhydenko/multilanguage

(function () {
  "use strict";

  var languageAliases = {
    "iw": "he",
    "jw": "jv",
    "mo": "ro",
    "ru": "be",
    "sh": "sr",
    "ua": "uk"
  };

  var similarLanguageSets = [
    ["cs", "sk"],       // Czech / Slovak
    ["pt", "gl"],       // Portuguese / Galician
    ["no", "nb", "nn"]  // Norwegian / Bokmal / Nynorsk
  ];

  var languageSelect = document.getElementById("language");

  var isGeneratedSelect = !languageSelect;
  if (isGeneratedSelect) {
    languageSelect = document.createElement("select");
    languageSelect.id = "language";
    languageSelect.setAttribute("hidden", "");
    languageSelect.style.display = "none";
    document.body.appendChild(languageSelect);
  }

  var defaultTitle = document.title;
  var metadataTranslations = document.querySelectorAll("head meta[lang][content]");

  // Only translated content defines the available languages.
  var candidates = document.querySelectorAll("body [lang]");
  var localizedElements = [];
  var declaredLanguages = [];
  var languages = [];
  var options = [];

  for (var i = 0; i < candidates.length; i++) {
    var element = candidates[i];
    if (!element.lang || languageSelect.contains(element)) continue;

    localizedElements.push(element);
    var language = element.lang.toLowerCase();
    if (declaredLanguages.indexOf(language) === -1) {
      declaredLanguages.push(language);
    }
  }

  // Keep alias elements hidden by excluding their tags from the selectable languages.
  for (var k = 0; k < declaredLanguages.length; k++) {
    if (resolveLanguageAlias(declaredLanguages[k]) === declaredLanguages[k]) {
      languages.push(declaredLanguages[k]);
    }
  }

  while (languageSelect.firstChild) {
    languageSelect.removeChild(languageSelect.firstChild);
  }

  var browserLanguages = getBrowserLanguages();
  var defaultLanguage = browserLanguages.length ? browserLanguages[0] : (matchLanguage("en") || "en");
  var preferredLanguages = getPreferredLanguages();
  var groups = [[], []];
  for (var j = 0; j < languages.length; j++) {
    var option = document.createElement("option");
    option.value = languages[j];
    // Options must exist before the browser restores its selection.
    languageSelect.appendChild(option);
    options.push(option);
    var groupIndex = browserLanguages.indexOf(languages[j]) !== -1 ? 0 : 1;
    groups[groupIndex].push(option);
  }

  languageSelect.disabled = languages.length === 0;
  if (languages.length === 0) return;

  var groupSeparator = document.createElement("option");
  groupSeparator.value = "";
  groupSeparator.text = "────────";
  groupSeparator.disabled = true;
  groupSeparator.setAttribute("aria-hidden", "true");

  function setLanguage(lang) {
    lang = matchLanguage(lang) || defaultLanguage;
    document.documentElement.lang = lang;

    var displayNames = null;
    if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
      try {
        displayNames = new Intl.DisplayNames([lang], { type: "language" });
      } catch (error) {
        // Keep language codes if this locale is unsupported.
      }
    }

    for (var i = 0; i < options.length; i++) {
      var option = options[i];
      option.lang = lang;
      var label = option.value;
      if (displayNames) {
        try {
          var name = displayNames.of(option.value);
          label = name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
        } catch (error) {
          // Keep the language code if its display name is unavailable.
        }
      }
      option.text = label;
    }

    var collator = null;
    if (typeof Intl !== "undefined" && typeof Intl.Collator === "function") {
      try {
        collator = new Intl.Collator([lang], { sensitivity: "base" });
      } catch (error) {
        // Use the browser's basic locale comparison if this locale is unsupported.
      }
    }

    function compareOptions(first, second) {
      return collator ? collator.compare(first.text, second.text)
        : first.text.localeCompare(second.text);
    }

    for (var n = 0; n < groups.length; n++) {
      var group = groups[n];
      group.sort(compareOptions);
      if (n === 1 && groups[0].length && group.length) {
        languageSelect.appendChild(groupSeparator);
      }
      for (var m = 0; m < group.length; m++) {
        languageSelect.appendChild(group[m]);
      }
    }
    // Moving options can change the selection in some browsers.
    languageSelect.value = lang;

    for (var j = 0; j < localizedElements.length; j++) {
      var element = localizedElements[j];
      if (element.lang.toLowerCase() === lang) {
        element.removeAttribute("hidden");
      } else {
        element.setAttribute("hidden", "");
      }
    }

    document.title = getMetadata("page-title", lang, defaultTitle);
    updateLanguageLinks(lang);
  }

  function getMetadata(name, lang, fallback) {
    for (var i = 0; i < metadataTranslations.length; i++) {
      var metadata = metadataTranslations[i];
      if (metadata.getAttribute("name") === name && metadata.lang.toLowerCase() === lang) {
        var value = (metadata.getAttribute("content") || "")
          .replace(/\s+/g, " ").trim();
        return value || fallback;
      }
    }
    return fallback;
  }

  function getPreferredLanguages() {
    var matches = getPreferenceMatches(getLanguageParameter());
    var browserMatches = getBrowserLanguages();
    for (var i = 0; i < browserMatches.length; i++) {
      if (matches.indexOf(browserMatches[i]) === -1) {
        matches.push(browserMatches[i]);
      }
    }
    return matches;
  }

  function getBrowserLanguages() {
    var browser = typeof navigator !== "undefined" ? navigator : {};
    var preferences = browser.languages;
    if (!preferences || !preferences.length) {
      var browserLanguage = browser.language || browser.userLanguage;
      preferences = browserLanguage ? [browserLanguage] : [];
    }

    var matches = [];
    for (var i = 0; i < preferences.length; i++) {
      var preferenceMatches = getPreferenceMatches(preferences[i]);
      for (var j = 0; j < preferenceMatches.length; j++) {
        if (matches.indexOf(preferenceMatches[j]) === -1) {
          matches.push(preferenceMatches[j]);
        }
      }
    }
    return matches;
  }

  function getPreferenceMatches(language) {
    var directMatch = matchLanguage(language);
    if (directMatch) return [directMatch];
    if (typeof language !== "string") return [];

    var requestedLanguage = resolveLanguageAlias(language);
    var matches = [];
    for (var i = 0; i < similarLanguageSets.length; i++) {
      var set = similarLanguageSets[i];
      var belongsToSet = false;
      for (var j = 0; j < set.length; j++) {
        if (matchesLanguageRange(requestedLanguage, set[j])) {
          belongsToSet = true;
          break;
        }
      }
      if (!belongsToSet) continue;

      for (var k = 0; k < set.length; k++) {
        var match = matchLanguage(set[k]);
        // A script-specific member must not fall back to an unspecified script.
        if (match && matchesLanguageRange(match, set[k]) && matches.indexOf(match) === -1) {
          matches.push(match);
        }
      }
    }
    return matches;
  }

  function matchesLanguageRange(language, range) {
    range = range.toLowerCase();
    return language === range || language.indexOf(range + "-") === 0;
  }

  function resolveLanguageAlias(language) {
    var resolved = language.toLowerCase();
    var primaryLanguage = resolved.split("-")[0];
    var visited = [];
    while (Object.prototype.hasOwnProperty.call(languageAliases, primaryLanguage)) {
      // Ignore cyclic mappings rather than removing every language in the cycle.
      if (visited.indexOf(resolved) !== -1) return language.toLowerCase();
      visited.push(resolved);
      var replacement = languageAliases[primaryLanguage];
      if (typeof replacement !== "string" || declaredLanguages.indexOf(replacement.toLowerCase()) === -1) {
        break;
      }
      // An active primary-language alias replaces the full tag (en-UK -> en).
      resolved = replacement.toLowerCase();
      primaryLanguage = resolved.split("-")[0];
    }
    return resolved;
  }

  function matchLanguage(language) {
    if (typeof language !== "string") return null;
    var preferredLanguage = language.toLowerCase();
    var requestedScript = getLanguageScript(preferredLanguage);

    // Try the full language tag first, then less specific tags (en-UK -> en).
    while (preferredLanguage) {
      var resolvedLanguage = resolveLanguageAlias(preferredLanguage);
      if (languages.indexOf(resolvedLanguage) !== -1) {
        return resolvedLanguage;
      }
      // Prefer another version of the same language before a related language.
      for (var i = 0; i < languages.length; i++) {
        if (matchesLanguageRange(languages[i], resolvedLanguage)) {
          var availableScript = getLanguageScript(languages[i]);
          if (!requestedScript || !availableScript || requestedScript === availableScript) {
            return languages[i];
          }
        }
      }
      var separator = preferredLanguage.lastIndexOf("-");
      preferredLanguage = separator === -1 ? "" : preferredLanguage.slice(0, separator);
    }
    return null;
  }

  function getLanguageScript(language) {
    var subtags = language.toLowerCase().split("-");
    for (var i = 1; i < subtags.length; i++) {
      if (subtags[i].length === 1) break;
      if (/^[a-z]{4}$/.test(subtags[i])) return subtags[i];
    }
    return "";
  }

  function decodeQueryComponent(value) {
    try {
      return decodeURIComponent(value.replace(/\+/g, " "));
    } catch (error) {
      return null;
    }
  }

  function getLanguageParameter() {
    var search = typeof location !== "undefined" ? location.search : "";
    var parameters = (search || "").replace(/^\?/, "").split("&");
    for (var i = 0; i < parameters.length; i++) {
      var separator = parameters[i].indexOf("=");
      var name = separator === -1 ? parameters[i] : parameters[i].slice(0, separator);
      if (decodeQueryComponent(name) === "hl") {
        return separator === -1 ? "" : decodeQueryComponent(parameters[i].slice(separator + 1));
      }
    }
    return null;
  }

  function updateLanguageLinks(lang) {
    var links = document.querySelectorAll("a[data-language-link][href]");
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("href").trim();
      if (!href || href.charAt(0) === "#") continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^(https?|file):/i.test(href)) continue;

      var hashIndex = href.indexOf("#");
      var hash = hashIndex === -1 ? "" : href.slice(hashIndex);
      var target = hashIndex === -1 ? href : href.slice(0, hashIndex);
      var queryIndex = target.indexOf("?");
      var path = queryIndex === -1 ? target : target.slice(0, queryIndex);
      var parameters = queryIndex === -1 ? [] : target.slice(queryIndex + 1).split("&");
      var remaining = [];
      for (var j = 0; j < parameters.length; j++) {
        var name = parameters[j].split("=")[0];
        if (parameters[j] && decodeQueryComponent(name) !== "hl") {
          remaining.push(parameters[j]);
        }
      }
      if (lang !== defaultLanguage) {
        remaining.push("hl=" + encodeURIComponent(lang));
      }
      links[i].setAttribute("href", path + (remaining.length ? "?" + remaining.join("&") : "") + hash);
    }
  }

  languageSelect.addEventListener("change", function () {
    setLanguage(languageSelect.value);
  });

  window.addEventListener("pageshow", function () {
    // History navigation may restore form values after pageshow without a change event.
    window.setTimeout(function () {
      setLanguage(languageSelect.value);
      if (!isGeneratedSelect) {
        languageSelect.removeAttribute("hidden");
      }
    }, 0);
  });

  languageSelect.value = preferredLanguages.length ? preferredLanguages[0] : defaultLanguage;
})();
