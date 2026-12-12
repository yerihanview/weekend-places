const regions = document.querySelector('#regions');
const indoorToggle = document.querySelector('#indoor-only');
const places = document.querySelector('#places');
const empty = document.querySelector('#empty');
const count = document.querySelector('#results-count');
const title = document.querySelector('#results-title');
const resultsLayout = document.querySelector('#results-layout');
const cardTemplate = document.querySelector('#place-template');
const mapPanel = document.querySelector('#places-map');
const mapViewport = document.querySelector('#map-viewport');
const mapCanvas = document.querySelector('#map-canvas');
const mapMarkers = document.querySelector('#map-markers');
const mapSelection = document.querySelector('#map-selection');
const mapScale = document.querySelector('#map-scale');
let visiblePlaces = [];

async function loadPlaces() {
  if (location.protocol !== 'file:') {
    const response = await fetch('./data/places.json');
    if (!response.ok) throw new Error('Travel data could not be loaded.');
    return response.json();
  }

  return JSON.parse(document.querySelector('#offline-data').textContent);
}

function showPlacePhoto(card, place) {
  const { image, imageCredit } = place;
  if (typeof image !== 'string') return;
  const isIllustration = /^images\/[a-z0-9-]+\.svg$/.test(image);
  if (!isIllustration && !image.startsWith('https://')) return;

  const figure = card.querySelector('.place-photo');
  const photo = figure.querySelector('.place-image');
  photo.alt = isIllustration ? place.name + ' 분위기를 그린 임시 그림' : place.name + ' 사진';
  photo.addEventListener('error', () => { figure.hidden = true; }, { once: true });
  if (imageCredit) {
    const credit = figure.querySelector('.place-photo-credit');
    const author = credit.querySelector('.photo-author');
    const license = credit.querySelector('.photo-license');
    author.textContent = '사진 ' + imageCredit.author;
    author.href = imageCredit.source;
    license.textContent = imageCredit.license;
    license.href = imageCredit.licenseUrl;
    credit.hidden = false;
  }
  figure.hidden = false;
  photo.src = image;
}

function createCard(place, index) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  showPlacePhoto(card, place);
  const number = card.querySelector('.place-number');
  number.textContent = index + 1;
  card.querySelector('.place-kind').textContent = place.kind;
  card.querySelector('.place-name').textContent = place.name;
  card.querySelector('.place-desc').textContent = place.desc;

  const link = card.querySelector('.place-source');
  try {
    const source = new URL(place.source);
    if (!['https:', 'http:'].includes(source.protocol)) {
      link.remove();
      return card;
    }
    link.href = source.href;
    link.setAttribute('aria-label', `${place.name} 출처 보기 (새 탭)`);
  } catch {
    link.remove();
  }
  return card;
}

function hasCoordinates({ lat, lng }) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    Number.isFinite(lng) && Math.abs(lng) <= 180;
}

function selectPlace(entry) {
  for (const item of visiblePlaces) {
    item.card.classList.toggle('is-selected', item === entry);
    item.marker?.setAttribute('aria-pressed', String(item === entry));
  }
  mapSelection.textContent = `${entry.number}. ${entry.place.name}`;
}

function createMapMarker(entry) {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'map-marker';
  marker.textContent = entry.number;
  marker.title = entry.place.name;
  marker.setAttribute('aria-label', `${entry.number}. ${entry.place.name}`);
  marker.setAttribute('aria-pressed', 'false');
  marker.addEventListener('click', () => selectPlace(entry));
  return marker;
}

function drawMap() {
  const entries = visiblePlaces.filter(({ marker }) => marker);
  const { clientWidth: width, clientHeight: height } = mapViewport;
  if (!entries.length || !width || !height) return;

  const latitudes = entries.map(({ place }) => place.lat);
  const longitudes = entries.map(({ place }) => place.lng);
  const centerLat = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const centerLng = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;
  const longitudeScale = Math.cos(centerLat * Math.PI / 180);
  const latSpan = Math.max(Math.max(...latitudes) - Math.min(...latitudes), 0.04);
  const lngSpan = Math.max(Math.max(...longitudes) - Math.min(...longitudes), 0.04);
  const padding = Math.min(100, height / 3, width / 3);
  const scale = Math.min((width - padding) / (lngSpan * longitudeScale), (height - padding) / latSpan);
  const project = (lng, lat) => [
    width / 2 + (lng - centerLng) * longitudeScale * scale,
    height / 2 - (lat - centerLat) * scale,
  ];

  const pixelRatio = window.devicePixelRatio || 1;
  mapCanvas.width = Math.round(width * pixelRatio);
  mapCanvas.height = Math.round(height * pixelRatio);
  const context = mapCanvas.getContext('2d');
  context.scale(pixelRatio, pixelRatio);
  context.fillStyle = '#eff3e5';
  context.strokeStyle = '#c0d0ba';
  context.lineWidth = 1;

  for (const rings of boundaryPolygons) {
    context.beginPath();
    for (const ring of rings) {
      ring.forEach(([lng, lat], index) => {
        const [x, y] = project(lng, lat);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
    }
    context.fill('evenodd');
    context.stroke();
  }

  const positioned = [];
  const offsets = [[0, 0], [38, 0], [-38, 0], [0, -38], [0, 38], [38, -38], [-38, -38], [38, 38], [-38, 38]];
  for (const { place, marker } of entries) {
    const [x, y] = project(place.lng, place.lat);
    const candidates = offsets.map(([dx, dy]) => [x + dx, y + dy])
      .filter(([px, py]) => px >= 18 && py >= 18 && px <= width - 18 && py <= height - 18);
    const [px, py] = candidates.find(([cx, cy]) =>
      positioned.every(([otherX, otherY]) => Math.hypot(cx - otherX, cy - otherY) >= 37)) ?? [x, y];
    positioned.push([px, py]);
    marker.style.left = `${px}px`;
    marker.style.top = `${py}px`;
    if (px !== x || py !== y) {
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(x, y);
      context.strokeStyle = '#20533b';
      context.lineWidth = 1.5;
      context.stroke();
      context.beginPath();
      context.arc(x, y, 2.5, 0, Math.PI * 2);
      context.fillStyle = '#20533b';
      context.fill();
    }
  }

  const pixelsPerKm = scale / 111.2;
  const scaleKm = [10, 5, 2, 1, 0.5].find((km) => km * pixelsPerKm <= 80) ?? 0.5;
  mapScale.style.width = `${scaleKm * pixelsPerKm}px`;
  mapScale.textContent = `${scaleKm} km`;
}

function showRegion(region, data, indoorOnly) {
  const matches = data.places.filter((place) =>
    place.region === region && (!indoorOnly || place.indoor === true));
  const listType = indoorOnly ? '실내 여행지' : '여행지';
  for (const button of regions.children) {
    button.setAttribute('aria-pressed', String(button.textContent === region));
  }
  title.textContent = indoorOnly ? `${region} 실내 여행지` : `${region} 추천 여행지`;
  count.textContent = `${matches.length}곳`;
  count.setAttribute('aria-label', `${region} ${listType} ${matches.length}곳`);
  visiblePlaces = matches.map((place, index) => {
    const card = createCard(place, index);
    const entry = { place, card, number: index + 1, marker: null };
    const mapLink = card.querySelector('.place-map-link');
    if (hasCoordinates(place)) {
      entry.marker = createMapMarker(entry);
      mapLink.setAttribute('aria-label', `${place.name} 지도에서 보기`);
      mapLink.addEventListener('click', () => {
        selectPlace(entry);
        entry.marker.focus();
      });
    } else {
      mapLink.remove();
    }
    return entry;
  });
  const markers = visiblePlaces.map(({ marker }) => marker).filter(Boolean);
  places.replaceChildren(...visiblePlaces.map(({ card }) => card));
  mapMarkers.replaceChildren(...markers);
  mapSelection.textContent = '핀을 눌러 장소를 확인하세요.';
  mapPanel.hidden = markers.length === 0;
  resultsLayout.classList.toggle('has-map', markers.length > 0);
  drawMap();
  empty.hidden = matches.length > 0;
  empty.textContent = indoorOnly
    ? '이 지역에 등록된 실내 여행지가 없어요.'
    : '아직 이 지역에 등록된 여행지가 없어요.';
}

async function start() {
  try {
    const data = await loadPlaces();
    let selectedRegion = data.regions[0];
    let indoorOnly = false;
    const render = () => showRegion(selectedRegion, data, indoorOnly);
    for (const region of data.regions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = region;
      button.addEventListener('click', () => {
        selectedRegion = region;
        render();
      });
      regions.append(button);
    }
    indoorToggle.addEventListener('click', () => {
      indoorOnly = !indoorOnly;
      indoorToggle.setAttribute('aria-pressed', String(indoorOnly));
      render();
    });
    render();
    indoorToggle.hidden = false;
  } catch (error) {
    empty.textContent = '여행지 정보를 불러오지 못했어요. 페이지를 다시 열어 주세요.';
    empty.hidden = false;
    console.error(error);
  }
}

if ('ResizeObserver' in window) {
  new ResizeObserver(drawMap).observe(mapViewport);
} else {
  window.addEventListener('resize', drawMap);
}
start();
