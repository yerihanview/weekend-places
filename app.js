const regions = document.querySelector('#regions');
const places = document.querySelector('#places');
const empty = document.querySelector('#empty');
const count = document.querySelector('#results-count');
const title = document.querySelector('#results-title');
const cardTemplate = document.querySelector('#place-template');

const kindIcons = {
  궁궐: '🏯', 산: '⛰', 박물관: '🏛', 전망대: '🔭', 해변: '🌊',
  해안: '🌊', 마을: '🏘', 사찰: '🏯', 고택: '🏠',
};

async function loadPlaces() {
  if (location.protocol !== 'file:') {
    const response = await fetch('./data/places.json');
    if (!response.ok) throw new Error('Travel data could not be loaded.');
    return response.json();
  }

  return JSON.parse(document.querySelector('#offline-data').textContent);
}

function createCard(place) {
  const card = cardTemplate.content.cloneNode(true);
  const icon = card.querySelector('.place-icon');
  icon.textContent = kindIcons[place.kind] ?? '📍';
  icon.dataset.kind = place.kind;
  card.querySelector('.place-kind').textContent = place.kind;
  card.querySelector('.place-name').textContent = place.name;
  card.querySelector('.place-desc').textContent = place.desc;

  const link = card.querySelector('.place-source');
  const source = URL.canParse(place.source) ? new URL(place.source) : null;
  if (source && ['https:', 'http:'].includes(source.protocol)) {
    link.href = source.href;
    link.setAttribute('aria-label', `${place.name} 출처 보기 (새 탭)`);
  } else {
    link.remove();
  }
  return card;
}

function showRegion(region, data) {
  const matches = data.places.filter((place) => place.region === region);
  for (const button of regions.children) {
    button.setAttribute('aria-pressed', String(button.textContent === region));
  }
  title.textContent = `${region} 추천 여행지`;
  count.textContent = `${matches.length}곳`;
  count.setAttribute('aria-label', `${region} 여행지 ${matches.length}곳`);
  places.replaceChildren(...matches.map(createCard));
  empty.hidden = matches.length > 0;
  empty.textContent = '아직 이 지역에 등록된 여행지가 없어요.';
}

async function start() {
  try {
    const data = await loadPlaces();
    for (const region of data.regions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = region;
      button.addEventListener('click', () => showRegion(region, data));
      regions.append(button);
    }
    showRegion(data.regions[0], data);
  } catch (error) {
    empty.textContent = '여행지 정보를 불러오지 못했어요. 페이지를 다시 열어 주세요.';
    empty.hidden = false;
    console.error(error);
  }
}

start();
