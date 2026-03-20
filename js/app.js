// DealGuard Web App
// Paste an Amazon.ca link, get price analysis

const urlInput = document.getElementById('urlInput');
const checkBtn = document.getElementById('checkBtn');
const errorMsg = document.getElementById('errorMsg');
const resultsSection = document.getElementById('results');
const loadingSection = document.getElementById('loading');

checkBtn.addEventListener('click', checkPrice);
urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkPrice();
});

// Also handle paste — auto-check when user pastes a URL
urlInput.addEventListener('paste', () => {
  setTimeout(() => {
    const value = urlInput.value.trim();
    if (extractAsin(value)) {
      checkPrice();
    }
  }, 100);
});

function extractAsin(url) {
  // Match Amazon ASIN from various URL formats
  // /dp/ASIN, /gp/product/ASIN, /product/ASIN
  const patterns = [
    /\/dp\/([A-Z0-9]{10})/,
    /\/gp\/product\/([A-Z0-9]{10})/,
    /\/product\/([A-Z0-9]{10})/,
    /\?.*asin=([A-Z0-9]{10})/i
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }

  // Check if the input is just an ASIN
  if (/^[A-Z0-9]{10}$/.test(url)) return url;

  return null;
}

async function checkPrice() {
  const url = urlInput.value.trim();
  if (!url) return;

  const asin = extractAsin(url);
  if (!asin) {
    showError('Please paste a valid Amazon.ca product link.');
    return;
  }

  hideError();
  showLoading();
  checkBtn.disabled = true;
  checkBtn.textContent = 'Checking...';

  try {
    // Scrape product info from Amazon
    const productData = await fetchAmazonProduct(asin);

    // Get CamelCamelCamel chart URL
    const chartUrl = `https://charts.camelcamelcamel.com/ca/${asin}/amazon.png?force=1&desired=false&legend=1&ilt=1&tp=all&zero=0&w=700&h=250&fo=0&lang=en`;

    // Try to get price stats from CamelCamelCamel
    const camelData = await fetchCamelStats(asin);

    hideLoading();
    showResults(productData, camelData, chartUrl, asin);
  } catch (err) {
    hideLoading();
    showError('Something went wrong. Please try again.');
    console.error(err);
  }

  checkBtn.disabled = false;
  checkBtn.textContent = 'Check Price';
}

async function fetchAmazonProduct(asin) {
  // We can't scrape Amazon directly from the browser (CORS).
  // Instead, we'll use what we can get from the URL and show the chart.
  // For the MVP, we'll show basic info and let the chart do the talking.
  return {
    asin: asin,
    title: null, // We'll try to get this from CamelCamelCamel
    price: null,
    imageUrl: `https://images-na.ssl-images-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`
  };
}

async function fetchCamelStats(asin) {
  // Try to fetch the CamelCamelCamel page
  // This may be blocked by CORS in the browser, which is expected
  try {
    const response = await fetch(`https://ca.camelcamelcamel.com/product/${asin}`, {
      mode: 'cors'
    });
    if (response.ok) {
      const html = await response.text();
      return parseCamelHtml(html);
    }
  } catch (e) {
    // CORS blocked — expected in browser context
    console.log('CamelCamelCamel CORS blocked (expected), using chart-only mode');
  }

  return null;
}

function parseCamelHtml(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  let lowestPrice = null, highestPrice = null, averagePrice = null, currentPrice = null, title = null;

  // Get title
  const titleEl = doc.querySelector('h1');
  if (titleEl) title = titleEl.textContent.trim();

  // Look for price table rows
  const rows = doc.querySelectorAll('tr');
  for (const row of rows) {
    const cells = row.querySelectorAll('td, th');
    if (cells.length >= 2) {
      const label = cells[0].textContent.toLowerCase().trim();
      const value = parsePrice(cells[1].textContent);
      if (value !== null) {
        if (label.includes('current')) currentPrice = value;
        else if (label.includes('lowest')) lowestPrice = value;
        else if (label.includes('highest')) highestPrice = value;
        else if (label.includes('average')) averagePrice = value;
      }
    }
  }

  if (!averagePrice && lowestPrice && highestPrice) {
    averagePrice = Math.round(((lowestPrice + highestPrice) / 2) * 100) / 100;
  }

  if (lowestPrice === null) return null;

  return { lowestPrice, highestPrice, averagePrice, currentPrice, title };
}

function parsePrice(text) {
  if (!text) return null;
  const cleaned = text.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return isNaN(num) || num <= 0 ? null : Math.round(num * 100) / 100;
}

function showResults(product, camelData, chartUrl, asin) {
  resultsSection.style.display = 'block';

  // Product image
  const imgEl = document.getElementById('productImage');
  imgEl.src = product.imageUrl;
  imgEl.onerror = () => {
    imgEl.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f3f4f6"/><text x="50" y="55" text-anchor="middle" fill="#9ca3af" font-size="12" font-family="system-ui">No Image</text></svg>');
  };

  // Title
  const titleEl = document.getElementById('productTitle');
  titleEl.textContent = (camelData && camelData.title) || `Amazon Product ${asin}`;

  // Current price
  const priceEl = document.getElementById('currentPrice');
  if (camelData && camelData.currentPrice) {
    priceEl.textContent = `$${camelData.currentPrice.toFixed(2)}`;
  } else {
    priceEl.textContent = 'See chart';
  }

  // Stats
  const lowestEl = document.getElementById('lowestPrice');
  const averageEl = document.getElementById('averagePrice');
  const highestEl = document.getElementById('highestPrice');

  if (camelData) {
    lowestEl.textContent = camelData.lowestPrice ? `$${camelData.lowestPrice.toFixed(2)}` : '—';
    averageEl.textContent = camelData.averagePrice ? `$${camelData.averagePrice.toFixed(2)}` : '—';
    highestEl.textContent = camelData.highestPrice ? `$${camelData.highestPrice.toFixed(2)}` : '—';
  } else {
    lowestEl.textContent = '—';
    averageEl.textContent = '—';
    highestEl.textContent = '—';
  }

  // Chart
  document.getElementById('priceChart').src = chartUrl;

  // Verdict
  const verdictSection = document.getElementById('verdictSection');
  const verdictIcon = document.getElementById('verdictIcon');
  const verdictTitle = document.getElementById('verdictTitle');
  const verdictDetail = document.getElementById('verdictDetail');
  const verdictBadge = document.getElementById('verdictBadge');

  if (camelData && camelData.currentPrice && camelData.lowestPrice) {
    const current = camelData.currentPrice;
    const lowest = camelData.lowestPrice;
    const highest = camelData.highestPrice;
    const average = camelData.averagePrice;

    if (current <= lowest * 1.05) {
      setVerdict('great', 'Great Deal!', `This is near the all-time lowest price of $${lowest.toFixed(2)}. Buy with confidence!`, verdictSection, verdictIcon, verdictTitle, verdictDetail, verdictBadge);
    } else if (current <= average) {
      setVerdict('good', 'Good Deal', `Below the average price of $${average.toFixed(2)}. Solid time to buy.`, verdictSection, verdictIcon, verdictTitle, verdictDetail, verdictBadge);
    } else if (current <= highest * 0.85) {
      setVerdict('average', 'Average Price', `Not the best, not the worst. It's been as low as $${lowest.toFixed(2)}.`, verdictSection, verdictIcon, verdictTitle, verdictDetail, verdictBadge);
    } else {
      setVerdict('bad', 'Wait for a Drop', `This is near the highest price we've seen. It's been as low as $${lowest.toFixed(2)}.`, verdictSection, verdictIcon, verdictTitle, verdictDetail, verdictBadge);
    }
  } else {
    setVerdict('neutral', 'Check the Chart', 'We couldn\'t pull exact numbers, but the price history chart above shows how this price compares over time.', verdictSection, verdictIcon, verdictTitle, verdictDetail, verdictBadge);
  }

  // Scroll to results
  resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setVerdict(type, title, detail, section, iconEl, titleEl, detailEl, badgeEl) {
  section.className = `verdict-section ${type}`;

  const icons = { great: '🟢', good: '🔵', average: '🟡', bad: '🔴', neutral: '📊' };
  const colors = { great: '#059669', good: '#2563eb', average: '#d97706', bad: '#dc2626', neutral: '#6b7280' };

  iconEl.textContent = icons[type];
  titleEl.textContent = title;
  detailEl.textContent = detail;

  badgeEl.textContent = title;
  badgeEl.style.background = colors[type];
}

function showLoading() {
  loadingSection.style.display = 'block';
  resultsSection.style.display = 'none';
}

function hideLoading() {
  loadingSection.style.display = 'none';
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.style.display = 'block';
}

function hideError() {
  errorMsg.style.display = 'none';
}
