const passages = [
  { id: "fatiha", label: "Fâtiha Suresi", title: "Fâtiha Suresi", surah: 1, ayahs: null, meta: "1. sure · 7 ayet" },
  { id: "ikhlas", label: "İhlâs Suresi", title: "İhlâs Suresi", surah: 112, ayahs: null, meta: "112. sure · 4 ayet" },
  { id: "felak", label: "Felak Suresi", title: "Felak Suresi", surah: 113, ayahs: null, meta: "113. sure · 5 ayet" },
  { id: "nas", label: "Nâs Suresi", title: "Nâs Suresi", surah: 114, ayahs: null, meta: "114. sure · 6 ayet" },
  { id: "kursi", label: "Âyetü'l-Kürsî", title: "Âyetü'l-Kürsî", surah: 2, ayahs: [255], meta: "2. sure · 255. ayet" },
  { id: "yasin", label: "Yâsîn Suresi", title: "Yâsîn Suresi", surah: 36, ayahs: null, meta: "36. sure · 83 ayet" },
  { id: "mulk", label: "Mülk · Tebâreke", title: "Mülk (Tebâreke) Suresi", surah: 67, ayahs: null, meta: "67. sure · 30 ayet" },
  { id: "amenerrasulu", label: "Âmenerresûlü", title: "Âmenerresûlü", surah: 2, ayahs: [285, 286], meta: "2. sure · 285–286. ayetler" }
];

const apiBase = "https://api.alquran.cloud/v1";
const translationBase = "https://quranenc.com/api/v1/translation/sura/turkish_rwwad";
const picker = document.querySelector("#surah-picker");
const list = document.querySelector("#ayah-list");
const title = document.querySelector("#surah-title");
const meta = document.querySelector("#surah-meta");
const arabicName = document.querySelector("#arabic-name");
const audio = document.querySelector("#surah-audio");
const audioStatus = document.querySelector("#audio-status");
const contentCache = new Map();
let selectedPassage = passages[0];
let requestNumber = 0;
let audioPlaylist = [];
let audioIndex = 0;

function makePicker() {
  passages.forEach((passage, index) => {
    const button = document.createElement("button");
    button.className = "surah-option";
    button.type = "button";
    button.textContent = passage.label;
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", () => selectPassage(passage));
    picker.append(button);
  });
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "force-cache" });
  if (!response.ok) throw new Error(`İçerik kaynağı ${response.status} yanıtı verdi.`);
  return response.json();
}

async function getPassageData(surah) {
  if (contentCache.has(surah)) return contentCache.get(surah);
  const pending = Promise.all([
    fetchJson(`${apiBase}/surah/${surah}/editions/quran-uthmani,tr.transliteration`),
    fetchJson(`${translationBase}/${surah}`)
  ]).then(([textData, translationData]) => {
    if (textData.code !== 200 || !Array.isArray(textData.data) || textData.data.length < 2) {
      throw new Error("Arapça metin veya Türkçe okunuş alınamadı.");
    }
    if (!Array.isArray(translationData.result)) throw new Error("Türkçe meal alınamadı.");
    return {
      arabicSurah: textData.data[0],
      transliterationSurah: textData.data[1],
      translations: translationData.result
    };
  });
  contentCache.set(surah, pending);
  try {
    return await pending;
  } catch (error) {
    contentCache.delete(surah);
    throw error;
  }
}

function ayahCard(ayah, transliteration, translation) {
  const card = document.createElement("article");
  card.className = "ayah-card";

  const number = document.createElement("span");
  number.className = "ayah-number";
  number.textContent = ayah.numberInSurah;
  number.setAttribute("aria-label", `${ayah.numberInSurah}. ayet`);

  const arabic = document.createElement("p");
  arabic.className = "ayah-arabic";
  arabic.lang = "ar";
  arabic.dir = "rtl";
  arabic.textContent = ayah.text;

  const reading = document.createElement("p");
  reading.className = "ayah-reading";
  reading.lang = "tr-Latn";
  reading.textContent = transliteration.text;

  const meaning = document.createElement("p");
  meaning.className = "ayah-meaning";
  meaning.textContent = translation.translation;

  card.append(number, arabic, reading, meaning);
  if (translation.footnotes && translation.footnotes.trim()) {
    const footnotes = document.createElement("details");
    footnotes.className = "ayah-footnotes";
    const summary = document.createElement("summary");
    summary.textContent = "Meal dipnotları";
    const text = document.createElement("p");
    text.textContent = translation.footnotes;
    footnotes.append(summary, text);
    card.append(footnotes);
  }
  return card;
}

function setAudioUnavailable(message) {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  audioPlaylist = [];
  audioStatus.textContent = message;
}

async function loadAudio(surah, wantedAyahs, currentRequest) {
  try {
    const audioData = await fetchJson(`${apiBase}/surah/${surah}/ar.alafasy`);
    if (currentRequest !== requestNumber) return;
    const selected = audioData.data.ayahs.filter((ayah) => wantedAyahs.includes(ayah.numberInSurah));
    audioPlaylist = selected.map((ayah) => ayah.audio).filter(Boolean);
    audioIndex = 0;
    if (!audioPlaylist.length) {
      setAudioUnavailable("Bu bölüm için ses kaydı bulunamadı.");
      return;
    }
    audio.src = audioPlaylist[0];
    audio.load();
    audioStatus.textContent = selected.length > 1
      ? `${selected.length} ayet · sure boyunca sırayla çalar`
      : "Ses kaydı hazır";
  } catch {
    if (currentRequest === requestNumber) setAudioUnavailable("Ses kaydı şu an yüklenemedi.");
  }
}

async function selectPassage(passage) {
  selectedPassage = passage;
  const currentRequest = ++requestNumber;
  const wantedAyahs = passage.ayahs;

  [...picker.querySelectorAll("button")].forEach((button, index) => {
    button.setAttribute("aria-pressed", String(passages[index] === passage));
  });
  title.textContent = passage.title;
  meta.textContent = passage.meta;
  arabicName.textContent = "";
  list.replaceChildren();
  list.setAttribute("aria-busy", "true");
  const loading = document.createElement("p");
  loading.className = "loading-state";
  loading.textContent = "Arapça metin, okunuş ve meal hazırlanıyor…";
  list.append(loading);
  setAudioUnavailable("Ses kaydı hazırlanıyor…");

  try {
    const data = await getPassageData(passage.surah);
    if (currentRequest !== requestNumber) return;

    arabicName.textContent = data.arabicSurah.name || "";
    const verses = data.arabicSurah.ayahs.filter((ayah) => !wantedAyahs || wantedAyahs.includes(ayah.numberInSurah));
    const transliterations = new Map(data.transliterationSurah.ayahs.map((ayah) => [ayah.numberInSurah, ayah]));
    const translations = new Map(data.translations.map((ayah) => [Number(ayah.aya), ayah]));

    list.replaceChildren();
    verses.forEach((ayah) => {
      const transliteration = transliterations.get(ayah.numberInSurah);
      const translation = translations.get(ayah.numberInSurah);
      if (transliteration && translation) list.append(ayahCard(ayah, transliteration, translation));
    });
    if (!list.childElementCount) {
      const unavailable = document.createElement("p");
      unavailable.className = "error-state";
      unavailable.textContent = "Bu bölümün ayetleri şu an görüntülenemedi.";
      list.append(unavailable);
    }
    list.removeAttribute("aria-busy");
    await loadAudio(passage.surah, verses.map((ayah) => ayah.numberInSurah), currentRequest);
  } catch (error) {
    if (currentRequest !== requestNumber) return;
    list.replaceChildren();
    const problem = document.createElement("p");
    problem.className = "error-state";
    problem.textContent = "Sure bilgileri şu an yüklenemedi. Lütfen internet bağlantınızı kontrol edip yeniden deneyin.";
    list.append(problem);
    list.removeAttribute("aria-busy");
    setAudioUnavailable("Ses kaydı kullanılamıyor.");
    console.error("Sure bilgisi yüklenemedi:", error);
  }
}

audio.addEventListener("ended", () => {
  if (audioIndex >= audioPlaylist.length - 1) {
    audioStatus.textContent = "Dinleme tamamlandı";
    return;
  }
  audioIndex += 1;
  audio.src = audioPlaylist[audioIndex];
  audio.play().catch(() => {
    audioStatus.textContent = "Devam etmek için oynat düğmesine dokunun.";
  });
});

audio.addEventListener("error", () => {
  if (audioPlaylist.length) audioStatus.textContent = "Ses kaydı açılamadı. İnternet bağlantınızı kontrol edin.";
});

makePicker();
selectPassage(selectedPassage);
