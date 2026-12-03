<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Онлайн-читалка</title>
  <script src="https://cloudflare.com"></script>
  <script src="https://jsdelivr.net"></script>
  <style>
    :root { --bg: #f4f4f6; --card: #ffffff; --text: #1a1a1a; --border: #dcdce0; }
    body.dark { --bg: #121212; --card: #1e1e1e; --text: #e0e0e0; --border: #333333; }
    body.sepia { --bg: #f4ecd8; --card: #fbf5e6; --text: #433422; --border: #dfd3b8; }

    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
    
    header { background: var(--card); border-bottom: 1px solid var(--border); padding: 10px 16px; display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; z-index: 10; }
    .controls-group { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    
    select, button, a.btn { background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 6px 10px; border-radius: 6px; font-size: 14px; cursor: pointer; text-decoration: none; white-space: nowrap; }
    select { max-width: 220px; }
    button:hover, a.btn:hover { opacity: 0.85; }

    #viewer-container { flex: 1; display: flex; justify-content: center; overflow: hidden; padding: 10px; position: relative; }
    #viewer { width: 100%; max-width: 900px; height: 100%; background: var(--card); border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,0.08); overflow: hidden; }
    
    footer { background: var(--card); border-top: 1px solid var(--border); padding: 10px 16px; display: flex; justify-content: center; align-items: center; gap: 20px; }
    #status { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 16px; text-align: center; padding: 20px; }
  </style>
</head>
<body>

  <header>
    <div class="controls-group">
      <a id="back-link" href="#" class="btn" title="Вернуться на сайт">← На сайт</a>
      <select id="toc"><option>Загрузка оглавления...</option></select>
    </div>
    <div class="controls-group">
      <button onclick="changeFont(-10)" title="Уменьшить шрифт">A−</button>
      <button onclick="changeFont(10)" title="Увеличить шрифт">A+</button>
      <button onclick="setTheme('light')" title="Светлая тема">☀️</button>
      <button onclick="setTheme('sepia')" title="Сепия">📜</button>
      <button onclick="setTheme('dark')" title="Ночная тема">🌙</button>
      <a id="download-link" href="#" download class="btn" title="Скачать EPUB">⬇ EPUB</a>
    </div>
  </header>

  <div id="viewer-container">
    <div id="status">Загрузка книги...</div>
    <div id="viewer"></div>
  </div>

  <footer>
    <button id="prev">← Назад</button>
    <button id="next">Вперед →</button>
  </footer>

  <script>
    // НАСТРОЙКИ
    const SITE_URL = "https://teach-junior-ewe.tilda.ws"; // Адрес вашего сайта на Tilda по умолчанию
    const DEFAULT_BOOK = "book.epub";              // Книга по умолчанию, если открыли без параметра

    const urlParams = new URLSearchParams(window.location.search);
    
    // Настройка кнопки "На сайт" (можно также передать конкретную страницу через ?back=...)
    const backParam = urlParams.get("back");
    document.getElementById("back-link").href = backParam || SITE_URL;

    // Получение имени книги (поддерживает кириллицу и пробелы)
    let bookFile = urlParams.get("book") || DEFAULT_BOOK;
    if (!bookFile.toLowerCase().endsWith(".epub")) {
      bookFile += ".epub";
    }

    // Защита от подстановки внешних сайтов
    if (bookFile.startsWith("http://") || bookFile.startsWith("https://") || bookFile.startsWith("//")) {
      document.getElementById("status").textContent = "Ошибка: разрешены только локальные файлы книг.";
      throw new Error("External URLs blocked");
    }

    // Безопасное кодирование кириллицы для скачивания и загрузки файла
    const encodedBookFile = encodeURI(bookFile);
    document.getElementById("download-link").href = encodedBookFile;
    document.getElementById("download-link").setAttribute("download", bookFile);

    const book = ePub(encodedBookFile);
    const rendition = book.renderTo("viewer", {
      width: "100%",
      height: "100%",
      spread: "none"
    });

    book.loaded.metadata.then((meta) => {
      if (meta.title) document.title = meta.title;
    });

    const storageKey = "epub-loc-" + bookFile;
    const savedLocation = localStorage.getItem(storageKey);

    rendition.display(savedLocation || undefined)
      .then(() => {
        document.getElementById("status").style.display = "none";
      })
      .catch(() => {
        document.getElementById("status").textContent = "Не удалось загрузить файл: " + bookFile;
      });

    rendition.on("relocated", (location) => {
      localStorage.setItem(storageKey, location.start.cfi);
      const select = document.getElementById("toc");
      if (select.options.length > 0) {
        for (let i = 0; i < select.options.length; i++) {
          if (location.start.href.includes(select.options[i].value.split("#")[0])) {
            select.selectedIndex = i;
            break;
          }
        }
      }
    });

    book.loaded.navigation.then((nav) => {
      const select = document.getElementById("toc");
      select.innerHTML = "";
      nav.toc.forEach((chapter) => {
        const option = document.createElement("option");
        option.textContent = chapter.label.trim();
        option.value = chapter.href;
        select.appendChild(option);
      });
      select.onchange = function() { rendition.display(this.value); };
    });

    let fontSize = 100;
    function changeFont(delta) {
      fontSize = Math.max(70, Math.min(200, fontSize + delta));
      rendition.themes.fontSize(fontSize + "%");
    }

    rendition.themes.register("light", { body: { color: "#1a1a1a", background: "#ffffff" } });
    rendition.themes.register("sepia", { body: { color: "#433422", background: "#fbf5e6" } });
    rendition.themes.register("dark", { body: { color: "#e0e0e0", background: "#1e1e1e" } });

    function setTheme(theme) {
      document.body.className = theme === "light" ? "" : theme;
      rendition.themes.select(theme);
    }

    document.getElementById("prev").onclick = () => rendition.prev();
    document.getElementById("next").onclick = () => rendition.next();
    document.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft") rendition.prev();
      if (e.key === "ArrowRight") rendition.next();
    });
  </script>
</body>
</html>
