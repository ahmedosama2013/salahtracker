// CONSTANTS
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_NAMES = {
    fajr: 'Fajr',
    dhuhr: 'Dhuhr',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Isha'
};

const STORAGE_KEY = 'prayertracker_app_state';

// STATE
let appState = {
    records: {},
    hasSeenWelcome: false,
    settings: defaultSettings(),
    timesCache: null
};

// PRAYER TIME CONSTANTS
const TIME_PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const API_KEYS = {
    fajr: 'Fajr',
    sunrise: 'Sunrise',
    dhuhr: 'Dhuhr',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Isha'
};

function defaultSettings() {
    return { city: '', country: '', method: '', school: '0' };
}

let activeTab = 'today';
let currentCalDate = new Date();
let selectedCalDateStr = null;

// DATE HELPERS
function getTodayStr() {
    return formatDateStr(new Date());
}

function formatDateStr(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function parseDateStr(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
}

function formatDisplayDate(date) {
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

// STORAGE
function loadState() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && typeof parsed === 'object') {
                appState.records = parsed.records || {};
                appState.hasSeenWelcome = !!parsed.hasSeenWelcome;

                appState.settings = { ...defaultSettings(), ...(parsed.settings || {}) };
                delete appState.settings.iqamah;
                appState.timesCache = parsed.timesCache || null;
            }
        }
    } catch (e) {
        console.error('Failed to load state:', e);
    }
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (e) {
        console.error('Failed to save state:', e);
    }
}

// RECORD HELPERS
function getDayRecord(dateStr) {
    if (!appState.records[dateStr]) {
        appState.records[dateStr] = {
            fajr: false,
            dhuhr: false,
            asr: false,
            maghrib: false,
            isha: false
        };
    }
    return appState.records[dateStr];
}

function countCompletedPrayers(record) {
    if (!record) return 0;
    return PRAYERS.reduce((acc, p) => acc + (record[p] ? 1 : 0), 0);
}

function isPerfectDay(record) {
    return countCompletedPrayers(record) === 5;
}

// NAVIGATION
function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === `tab-${tabName}`);
    });
}

function changeMonth(offset) {
    const newMonth = currentCalDate.getMonth() + offset;
    currentCalDate.setDate(1); // Safely reset to start to avoid skipping months due to lengths
    currentCalDate.setMonth(newMonth);

    updateSelectedDateAfterMonthChange();
    renderCalendar();
    renderCalendarDetails(selectedCalDateStr);
}

function updateSelectedDateAfterMonthChange() {
    const now = new Date();
    const isCurrentMonthYear = currentCalDate.getMonth() === now.getMonth() && currentCalDate.getFullYear() === now.getFullYear();

    if (isCurrentMonthYear) {
        // We navigated back to the current month - default to TODAY
        selectedCalDateStr = getTodayStr();
    } else {
        // We're looking at a different month - default to the LAST day of that month
        const lastDay = new Date(currentCalDate.getFullYear(), currentCalDate.getMonth() + 1, 0);
        selectedCalDateStr = formatDateStr(lastDay);
    }
}

// STREAKS
function calculateStreaks() {
    const todayStr = getTodayStr();
    
    let currentStreak = 0;
    let checkDate = new Date();
    let checkStr = formatDateStr(checkDate);
    
    const todayRecord = appState.records[todayStr];
    if (todayRecord && isPerfectDay(todayRecord)) {
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
        checkStr = formatDateStr(checkDate);
    } else {
        checkDate.setDate(checkDate.getDate() - 1);
        checkStr = formatDateStr(checkDate);
    }
    
    while (appState.records[checkStr] && isPerfectDay(appState.records[checkStr])) {
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
        checkStr = formatDateStr(checkDate);
    }
    
    let bestStreak = 0;
    const sortedDates = Object.keys(appState.records)
        .filter(d => d <= todayStr)
        .sort();
        
    let tempStreak = 0;
    let prevDate = null;
    
    for (const dateStr of sortedDates) {
        const rec = appState.records[dateStr];
        if (isPerfectDay(rec)) {
            if (prevDate) {
                const diffDays = Math.round((parseDateStr(dateStr) - parseDateStr(prevDate)) / (1000 * 60 * 60 * 24));
                if (diffDays === 1) {
                    tempStreak++;
                } else {
                    tempStreak = 1;
                }
            } else {
                tempStreak = 1;
            }
            prevDate = dateStr;
            if (tempStreak > bestStreak) {
                bestStreak = tempStreak;
            }
        } else {
            tempStreak = 0;
            prevDate = null;
        }
    }
    
    return { currentStreak, bestStreak };
}

// RENDER FUNCTIONS
function renderHeaderDate() {
    document.getElementById('current-date-text').textContent = formatDisplayDate(new Date());
}

function renderTodayTracker() {
    const todayStr = getTodayStr();
    const record = getDayRecord(todayStr);
    const completedCount = countCompletedPrayers(record);
    const percentage = Math.round((completedCount / 5) * 100);

    document.getElementById('progress-count').textContent = `${completedCount} / 5`;
    document.getElementById('progress-percentage').textContent = `${percentage}%`;
    document.querySelectorAll('#progress-segments .seg').forEach(seg => {
        seg.classList.toggle('done', !!record[seg.dataset.prayer]);
    });

    const prayersList = document.getElementById('prayers-list');
    prayersList.innerHTML = '';

    const times = getTodayTimes();

    PRAYERS.forEach((prayer, index) => {
        const isCompleted = !!record[prayer];
        let timeHtml = '';
        if (times) {
            timeHtml = `<span class="prayer-time">${formatMinutes(times[prayer])}</span>`;
        }
        
        const row = document.createElement('div');
        row.className = `prayer-row ${isCompleted ? 'completed' : ''}`;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-pressed', String(isCompleted));
        row.tabIndex = 0;

        row.innerHTML = `
            <div class="prayer-info">
                <span class="prayer-name">${PRAYER_NAMES[prayer]}</span>
                ${timeHtml}
            </div>
            <div class="prayer-check-btn">
                <svg class="prayer-check-icon" viewBox="0 0 24 24">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            </div>
        `;

        const toggle = () => {
            record[prayer] = !record[prayer];
            saveState();
            renderAll();
        };
        row.addEventListener('click', toggle);
        row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle();
                const rows = document.querySelectorAll('#prayers-list .prayer-row');
                if (rows[index]) rows[index].focus();
            }
        });

        prayersList.appendChild(row);
    });
}

function renderStreaks() {
    const { currentStreak, bestStreak } = calculateStreaks();
    document.getElementById('current-streak').textContent = currentStreak;
    document.getElementById('best-streak').textContent = bestStreak;
    document.getElementById('stat-best-streak').textContent = bestStreak;
}

function renderRecentHistory() {
    const recentList = document.getElementById('recent-list');
    recentList.innerHTML = '';

    const today = new Date();
    
    for (let i = 0; i < 5; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dateStr = formatDateStr(d);
        const record = appState.records[dateStr] || {};

        let label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });

        const row = document.createElement('div');
        row.className = 'recent-row';

        const dotsHtml = PRAYERS.map(p => `<div class="recent-dot ${record[p] ? 'done' : ''}"></div>`).join('');

        row.innerHTML = `
            <span class="recent-day-label">${label}</span>
            <div class="recent-dots">${dotsHtml}</div>
        `;

        recentList.appendChild(row);
    }
}

// CALENDAR WITH CIRCULAR PROGRESS RINGS
function renderCalendar() {
    const year = currentCalDate.getFullYear();
    const month = currentCalDate.getMonth();

    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    document.getElementById('calendar-month-year').textContent = `${monthNames[month]} ${year}`;

    const daysGrid = document.getElementById('calendar-days-grid');
    daysGrid.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const offset = firstDay === 0 ? 6 : firstDay - 1; // Mon=0
    const totalDays = new Date(year, month + 1, 0).getDate();
    const todayStr = getTodayStr();

    for (let i = 0; i < offset; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'cal-cell empty';
        daysGrid.appendChild(emptyCell);
    }

    const circumference = 2 * Math.PI * 14;

    for (let day = 1; day <= totalDays; day++) {
        const cellDate = new Date(year, month, day);
        const dateStr = formatDateStr(cellDate);
        const record = appState.records[dateStr];
        const count = countCompletedPrayers(record);

        const isFuture = dateStr > todayStr;
        const cell = document.createElement('div');
        cell.className = 'cal-cell';
        if (dateStr === todayStr) cell.classList.add('today');
        if (selectedCalDateStr === dateStr) cell.classList.add('selected');

        const dashOffset = isFuture ? circumference : circumference - (count / 5) * circumference;

        cell.innerHTML = `
            <svg class="cal-ring-svg" viewBox="0 0 36 36">
                <circle class="cal-ring-bg" cx="18" cy="18" r="14" />
                <circle class="cal-ring-fill" cx="18" cy="18" r="14" 
                    stroke-dasharray="${circumference}" 
                    stroke-dashoffset="${dashOffset}" />
            </svg>
            <span class="cal-cell-num">${day}</span>
        `;

        if (!isFuture) {
            cell.addEventListener('click', () => {
                selectedCalDateStr = dateStr;
                renderCalendar();
                renderCalendarDetails(dateStr);
            });
        } else {
            cell.style.opacity = '0.3';
            cell.style.cursor = 'default';
        }

        daysGrid.appendChild(cell);
    }
}

// EDITABLE PAST PRAYER DETAILS
function renderCalendarDetails(dateStr) {
    const detailsContainer = document.getElementById('calendar-day-details');
    if (!dateStr) {
        detailsContainer.classList.add('hidden');
        return;
    }

    detailsContainer.classList.remove('hidden');

    const d = parseDateStr(dateStr);
    document.getElementById('details-date-title').textContent = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

    const record = getDayRecord(dateStr);
    const count = countCompletedPrayers(record);
    document.getElementById('details-summary').textContent = `${count} / 5`;

    const listEl = document.getElementById('details-prayers-list');
    listEl.innerHTML = '';

    PRAYERS.forEach((p, index) => {
        const isDone = !!record[p];
        const row = document.createElement('div');
        row.className = `detail-row ${isDone ? 'completed' : ''}`;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-pressed', String(isDone));
        row.tabIndex = 0;
        row.innerHTML = `
            <span class="detail-name">${PRAYER_NAMES[p]}</span>
            <span class="detail-status">${isDone ? 'Completed' : 'Not logged'}</span>
        `;

        const toggle = () => {
            record[p] = !record[p];
            saveState();
            renderAll();
        };
        row.addEventListener('click', toggle);
        row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle();
                const rows = document.querySelectorAll('#details-prayers-list .detail-row');
                if (rows[index]) rows[index].focus();
            }
        });

        listEl.appendChild(row);
    });
}

function renderStatistics() {
    const todayStr = getTodayStr();
    let totalCompleted = 0;
    let perfectDaysCount = 0;

    Object.keys(appState.records).forEach(dateStr => {
        if (dateStr <= todayStr) {
            const rec = appState.records[dateStr];
            const count = countCompletedPrayers(rec);
            totalCompleted += count;
            if (count === 5) perfectDaysCount++;
        }
    });

    document.getElementById('stat-total').textContent = totalCompleted;
    document.getElementById('stat-perfect-days').textContent = perfectDaysCount;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const daysPassedInMonth = now.getDate();

    let monthCompleted = 0;
    for (let i = 1; i <= daysPassedInMonth; i++) {
        const d = new Date(currentYear, currentMonth, i);
        const dStr = formatDateStr(d);
        const rec = appState.records[dStr];
        monthCompleted += countCompletedPrayers(rec);
    }

    const monthPossible = daysPassedInMonth * 5;
    const monthRate = monthPossible > 0 ? Math.round((monthCompleted / monthPossible) * 100) : 0;

    document.getElementById('stat-month-rate').textContent = `${monthRate}%`;
}

// PRAYER TIMES
function hasLocation() {
    const s = appState.settings;
    return !!(s.city.trim() && s.country.trim());
}

function timesCacheKey() {
    const s = appState.settings;
    return [s.city.trim().toLowerCase(), s.country.trim().toLowerCase(), s.method, s.school].join('|');
}

function getTodayTimes() {
    const c = appState.timesCache;
    if (!c || !hasLocation()) return null;
    if (c.date !== getTodayStr() || c.key !== timesCacheKey()) return null;
    return c.times;
}

function parseTimeToMinutes(str) {
    const m = /(\d{1,2}):(\d{2})/.exec(str || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function formatMinutes(total) {
    const t = ((Math.round(total) % 1440) + 1440) % 1440;
    const h = Math.floor(t / 60);
    const m = t % 60;
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

async function fetchPrayerTimes(date) {
    const s = appState.settings;
    const dd = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
    const params = new URLSearchParams({
        city: s.city.trim(),
        country: s.country.trim(),
        school: s.school
    });
    if (s.method !== '') params.set('method', s.method);

    const res = await fetch(`https://api.aladhan.com/v1/timingsByCity/${dd}?${params}`);
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.code !== 200) throw new Error('not-found');

    const times = {};
    for (const p of TIME_PRAYERS) {
        const v = parseTimeToMinutes(json.data.timings[API_KEYS[p]]);
        if (v === null) throw new Error('bad-data');
        times[p] = v;
    }
    return times;
}

let timesRequestId = 0;
let lastAutoFetchDate = null;

function setTimesStatus(msg, isError = false) {
    const el = document.getElementById('times-status');
    el.textContent = msg;
    el.classList.toggle('error', isError);
}

async function loadPrayerTimes() {
    if (!hasLocation()) {
        renderTimesEverywhere();
        return;
    }
    const id = ++timesRequestId;
    const dateStr = getTodayStr();
    const key = timesCacheKey();
    const btn = document.getElementById('location-submit');

    btn.disabled = true;
    setTimesStatus('Loading prayer times...');
    try {
        const times = await fetchPrayerTimes(parseDateStr(dateStr));
        if (id !== timesRequestId) return;
        appState.timesCache = { date: dateStr, key, times };
        saveState();
        const s = appState.settings;
        setTimesStatus(`Showing times for ${s.city.trim()}, ${s.country.trim()}`);
    } catch (e) {
        if (id !== timesRequestId) return;
        setTimesStatus(
            e.message === 'not-found'
                ? "Couldn't find that city. Check the spelling and country."
                : "Couldn't load prayer times. Check your connection and try again.",
            true
        );
    }
    btn.disabled = false;
    renderTimesEverywhere();
}

function renderNextPrayer() {
    const el = document.getElementById('next-prayer');
    el.innerHTML = '';
    const times = getTodayTimes();

    if (!times) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'link-btn';
        btn.textContent = hasLocation() ? 'Prayer times unavailable. Check settings' : 'Set your city to see prayer times';
        btn.addEventListener('click', () => switchTab('times'));
        el.appendChild(btn);
        return;
    }

    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const next = PRAYERS.find(p => times[p] > nowMin);
    el.textContent = next
        ? `Next: ${PRAYER_NAMES[next]} at ${formatMinutes(times[next])}`
        : 'Next: Fajr tomorrow';
}

function updateTimesDisplay() {
    const times = getTodayTimes();
    TIME_PRAYERS.forEach(p => {
        const adhanEl = document.querySelector(`[data-adhan="${p}"]`);
        if (adhanEl) adhanEl.textContent = times ? formatMinutes(times[p]) : '-';
    });
}

function renderTimesEverywhere() {
    renderTodayTracker();
    renderNextPrayer();
    updateTimesDisplay();
}

function buildTimesList() {
    const list = document.getElementById('times-list');
    list.innerHTML = '';
    TIME_PRAYERS.forEach(p => {
        const row = document.createElement('div');
        row.className = 'time-row';
        row.innerHTML = `
            <span class="time-name">${p === 'sunrise' ? 'Sunrise' : PRAYER_NAMES[p]}</span>
            <span class="time-value" data-adhan="${p}">-</span>
        `;
        list.appendChild(row);
    });
}

// CUSTOM DROPDOWN (replaces the browser's native select menu)
const CHEVRON_SVG = '<svg class="dropdown-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK_SVG = '<svg class="dropdown-check" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

function enhanceSelect(select) {
    const label = document.querySelector(`label[for="${select.id}"]`);

    const wrap = document.createElement('div');
    wrap.className = 'dropdown';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'field dropdown-trigger';
    trigger.id = `${select.id}-trigger`;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const valueEl = document.createElement('span');
    valueEl.className = 'dropdown-value';
    trigger.appendChild(valueEl);
    trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

    const menu = document.createElement('ul');
    menu.className = 'dropdown-menu';
    menu.setAttribute('role', 'listbox');
    if (label) {
        label.setAttribute('for', trigger.id);
        menu.setAttribute('aria-label', label.textContent);
    }
    menu.hidden = true;

    const items = Array.from(select.options).map(opt => {
        const li = document.createElement('li');
        li.className = 'dropdown-option';
        li.setAttribute('role', 'option');
        li.tabIndex = -1;
        li.dataset.value = opt.value;
        const text = document.createElement('span');
        text.textContent = opt.textContent;
        li.appendChild(text);
        li.insertAdjacentHTML('beforeend', CHECK_SVG);
        menu.appendChild(li);
        return li;
    });

    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    select.hidden = true;
    select.after(wrap);

    function sync() {
        const current = select.options[select.selectedIndex];
        valueEl.textContent = current ? current.textContent : '';
        items.forEach(li => li.setAttribute('aria-selected', String(li.dataset.value === select.value)));
    }

    function focusItem(li) {
        if (!li) return;
        li.focus({ preventScroll: true });
        li.scrollIntoView({ block: 'nearest' });
    }

    function open() {
        menu.hidden = false;
        wrap.classList.remove('up');
        const t = trigger.getBoundingClientRect();
        const m = menu.getBoundingClientRect();
        if (m.bottom > window.innerHeight && t.top > window.innerHeight - t.bottom) {
            wrap.classList.add('up');
        }
        wrap.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        focusItem(items.find(li => li.dataset.value === select.value) || items[0]);
    }

    function close(returnFocus) {
        if (menu.hidden) return;
        menu.hidden = true;
        wrap.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
        if (returnFocus) trigger.focus();
    }

    function choose(li) {
        select.value = li.dataset.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        sync();
        close(true);
    }

    trigger.addEventListener('click', () => (menu.hidden ? open() : close(true)));
    trigger.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (menu.hidden) open();
        }
    });

    menu.addEventListener('click', (e) => {
        const li = e.target.closest('.dropdown-option');
        if (li) choose(li);
    });
    menu.addEventListener('keydown', (e) => {
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            focusItem(items[Math.min(i + 1, items.length - 1)]);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            focusItem(items[Math.max(i - 1, 0)]);
        } else if (e.key === 'Home') {
            e.preventDefault();
            focusItem(items[0]);
        } else if (e.key === 'End') {
            e.preventDefault();
            focusItem(items[items.length - 1]);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (i >= 0) choose(items[i]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            close(true);
        } else if (e.key === 'Tab') {
            close(false);
        }
    });

    document.addEventListener('pointerdown', (e) => {
        if (!wrap.contains(e.target)) close(false);
    });

    sync();
}

function setupTimesTab() {
    const s = appState.settings;
    const cityInput = document.getElementById('city-input');
    const countryInput = document.getElementById('country-input');
    const methodSelect = document.getElementById('method-select');
    const schoolSelect = document.getElementById('school-select');

    cityInput.value = s.city;
    countryInput.value = s.country;
    methodSelect.value = s.method;
    schoolSelect.value = s.school;

    document.getElementById('location-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const cur = appState.settings;
        cur.city = cityInput.value.trim();
        cur.country = countryInput.value.trim();
        cur.method = methodSelect.value;
        cur.school = schoolSelect.value;
        saveState();
        lastAutoFetchDate = getTodayStr();
        loadPrayerTimes();
    });

    buildTimesList();
    enhanceSelect(methodSelect);
    enhanceSelect(schoolSelect);
}

// Refetch after midnight, and keep "Next" fresh
function tickTimes() {
    renderNextPrayer();
    const c = appState.timesCache;
    if (hasLocation() && c && c.date !== getTodayStr() && lastAutoFetchDate !== getTodayStr()) {
        lastAutoFetchDate = getTodayStr();
        loadPrayerTimes();
    }
}

function renderAll() {
    renderHeaderDate();
    renderNextPrayer();
    updateTimesDisplay();
    renderTodayTracker();
    renderStreaks();
    renderRecentHistory();
    renderCalendar();
    if (selectedCalDateStr) renderCalendarDetails(selectedCalDateStr);
    renderStatistics();
}

// WELCOME MODAL LOGIC
function checkWelcomeModal() {
    const modal = document.getElementById('welcome-modal');
    if (modal && !appState.hasSeenWelcome) {
        modal.classList.remove('hidden');
    }
}

function setupModalEventListeners() {
    const modal = document.getElementById('welcome-modal');
    const getStartedBtn = document.getElementById('modal-get-started');

    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', () => {
            appState.hasSeenWelcome = true;
            saveState();
            modal.classList.add('hidden');
        });
    }
}

function setupEventListeners() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchTab(e.target.dataset.tab);
        });
    });

    document.getElementById('prev-month').addEventListener('click', () => changeMonth(-1));
    document.getElementById('next-month').addEventListener('click', () => changeMonth(1));
}

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
    loadState();
    setupEventListeners();
    setupModalEventListeners();
    setupTimesTab();

    selectedCalDateStr = getTodayStr();
    renderAll();
    checkWelcomeModal();

    if (hasLocation() && !getTodayTimes()) {
        lastAutoFetchDate = getTodayStr();
        loadPrayerTimes();
    }
    setInterval(tickTimes, 30000);

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) tickTimes();
    });
});
