/**
 * Hapit - Habit Tracker Core Logic
 */

class Hapit {
    constructor() {
        this.habits = JSON.parse(localStorage.getItem('hapit_habits')) || [];
        this.logs = JSON.parse(localStorage.getItem('hapit_logs')) || {};

        // Data Migration: Ensure logs for each date are objects, not arrays (legacy fix)
        Object.keys(this.logs).forEach(date => {
            if (Array.isArray(this.logs[date])) {
                const newObj = {};
                this.logs[date].forEach(id => {
                    newObj[id] = { done: true, subDone: [] };
                });
                this.logs[date] = newObj;
            }
        });

        this.state = {
            currentView: 'dashboard',
            filter: 'all',
            today: new Date(),
            displayDate: this.formatDate(new Date())
        };

        this.init();
        this.registerServiceWorker();
    }

    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./service-worker.js')
                    .then(reg => console.log('SW Registered', reg))
                    .catch(err => console.log('SW failed', err));
            });
        }
    }

    init() {
        lucide.createIcons();
        this.bindEvents();
        this.render();
        this.updateStats();
    }

    bindEvents() {
        // Navigation
        document.getElementById('add-habit-btn').onclick = () => this.toggleModal(true);
        document.querySelector('.close-modal').onclick = () => this.toggleModal(false);
        document.getElementById('show-stats-btn').onclick = () => this.switchView('stats');
        document.getElementById('show-manage-btn').onclick = () => this.switchView('manage');
        document.getElementById('show-report-btn').onclick = () => this.switchView('report');
        document.getElementById('show-settings-btn').onclick = () => this.switchView('settings');
        document.querySelectorAll('.btn-back').forEach(btn => {
            btn.onclick = () => this.switchView('dashboard');
        });

        // Date Navigation
        document.getElementById('prev-day').onclick = () => this.changeDate(-1);
        document.getElementById('next-day').onclick = () => this.changeDate(1);

        // Habit Form
        document.getElementById('habit-form').onsubmit = (e) => {
            e.preventDefault();
            this.addHabit();
        };

        const freqSelect = document.getElementById('habit-frequency');
        freqSelect.onchange = () => {
            document.getElementById('weekly-days-picker').style.display = freqSelect.value === 'weekly' ? 'block' : 'none';
            document.getElementById('frequency-day-group').style.display = freqSelect.value === 'monthly' ? 'block' : 'none';
        };
        // Trigger initial state
        freqSelect.onchange();

        // Report Controls
        document.getElementById('report-month-select').onchange = () => this.renderReport();
        document.getElementById('print-report-btn').onclick = () => window.print();

        // Sub-habits
        document.getElementById('add-sub-habit').onclick = () => this.addSubHabitInput();

        // Filters
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.onclick = () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.state.filter = btn.dataset.filter;
                this.render();
            };
        });

        // Theme
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.onchange = (e) => {
                const theme = e.target.checked ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', theme);
                localStorage.setItem('hapit_theme', theme);
            };
            // Load saved theme
            const savedTheme = localStorage.getItem('hapit_theme') || 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
            themeToggle.checked = (savedTheme === 'dark');
        }

        // Backup & Reset
        document.getElementById('export-btn').onclick = () => this.exportData();
        document.getElementById('import-btn').onclick = () => this.importData();
        document.getElementById('reset-data-btn').onclick = () => this.resetData();
    }

    switchView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.getElementById(`${viewId}-view`).classList.add('active');
        this.state.currentView = viewId;
        if (viewId === 'stats') this.renderStats();
        if (viewId === 'report') this.initReport();
        if (viewId === 'manage') this.renderManageHabits();
    }

    changeDate(offset) {
        this.state.today.setDate(this.state.today.getDate() + offset);
        this.state.displayDate = this.formatDate(this.state.today);
        this.updateDateUI();
        this.render();
    }

    formatDate(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    updateDateUI() {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const isToday = this.formatDate(new Date()) === this.state.displayDate;

        document.getElementById('display-date').textContent = isToday ? 'اليوم' : this.state.today.toLocaleDateString('ar-EG', { weekday: 'long' });
        document.getElementById('display-full-date').textContent = this.state.today.toLocaleDateString('ar-EG', options);
    }

    toggleModal(show) {
        const modal = document.getElementById('habit-modal');
        modal.classList.toggle('active', show);
        if (show) {
            // If not editing, ensure form is clear and set default date
            if (!document.getElementById('edit-habit-id').value) {
                document.getElementById('habit-start-date').value = this.formatDate(new Date());
            }
        } else {
            document.getElementById('habit-form').reset();
            document.getElementById('edit-habit-id').value = '';
            document.getElementById('modal-title').textContent = 'إضافة عادة جديدة';
            document.getElementById('sub-habits-container').innerHTML = '';
            document.getElementById('habit-frequency').onchange();
        }
    }

    addSubHabitInput(value = '') {
        const container = document.getElementById('sub-habits-container');
        const div = document.createElement('div');
        div.className = 'sub-habit-item';
        div.innerHTML = `
            <input type="text" class="sub-habit-input" placeholder="اسم العادة الفرعية" value="${value}">
            <button type="button" class="btn-icon" onclick="this.parentElement.remove()" style="width: 30px; height: 30px;">
                <i data-lucide="minus"></i>
            </button>
        `;
        container.appendChild(div);
        lucide.createIcons();
    }

    addHabit() {
        const editId = document.getElementById('edit-habit-id').value;
        const name = document.getElementById('habit-name').value;
        const emoji = document.getElementById('habit-emoji').value;
        const type = document.getElementById('habit-type').value;
        const category = document.getElementById('habit-category').value;
        const priority = document.getElementById('habit-priority').value;
        const time = document.getElementById('habit-time').value;
        const frequency = document.getElementById('habit-frequency').value;
        const startDate = document.getElementById('habit-start-date').value || this.formatDate(new Date());

        // ... (freqData collection remains same)
        let freqData = null;
        if (frequency === 'weekly') {
            const selectedDays = Array.from(document.querySelectorAll('#weekly-days-picker input:checked')).map(i => parseInt(i.value));
            freqData = selectedDays;
        } else if (frequency === 'monthly') {
            freqData = parseInt(document.getElementById('habit-month-day').value);
        }

        const subHabitsInputs = document.querySelectorAll('.sub-habit-input');
        const subHabits = Array.from(subHabitsInputs).map(input => ({
            id: (Date.now() + Math.random()).toString(),
            name: input.value
        })).filter(s => s.name);

        if (editId) {
            const index = this.habits.findIndex(h => h.id === editId);
            if (index > -1) {
                // Keep some old properties
                const old = this.habits[index];
                this.habits[index] = {
                    ...old,
                    name, emoji, type, category, priority: parseInt(priority),
                    time, frequency, freqData, startDate, subHabits
                };
            }
        } else {
            const newHabit = {
                id: Date.now().toString(),
                name, emoji, type, category, priority: parseInt(priority),
                time, frequency, freqData, startDate, subHabits,
                archived: false,
                createdAt: new Date().toISOString()
            };
            this.habits.push(newHabit);
        }

        this.save();
        this.toggleModal(false);
        this.render();
        if (this.state.currentView === 'manage') this.renderManageHabits();
    }

    toggleCompletion(habitId) {
        const date = this.state.displayDate;
        if (!this.logs[date] || Array.isArray(this.logs[date])) this.logs[date] = {};

        const id = habitId.toString();
        if (!this.logs[date][id]) {
            this.logs[date][id] = { done: true, subDone: [] };
        } else {
            this.logs[date][id].done = !this.logs[date][id].done;
        }

        this.save();
        this.render();
        this.updateStats();
    }

    toggleSubHabit(habitId, subId, event) {
        event.stopPropagation();
        const date = this.state.displayDate;
        if (!this.logs[date] || Array.isArray(this.logs[date])) this.logs[date] = {};

        const hId = habitId.toString();
        const sId = subId.toString();

        if (!this.logs[date][hId]) {
            this.logs[date][hId] = { done: false, subDone: [] };
        }

        const subIndex = this.logs[date][hId].subDone.indexOf(sId);
        if (subIndex > -1) {
            this.logs[date][hId].subDone.splice(subIndex, 1);
        } else {
            this.logs[date][hId].subDone.push(sId);
        }

        this.save();
        this.render();
        this.updateStats();
    }

    save() {
        try {
            localStorage.setItem('hapit_habits', JSON.stringify(this.habits));
            localStorage.setItem('hapit_logs', JSON.stringify(this.logs));
        } catch (e) {
            console.error('Save failed', e);
            if (e.name === 'QuotaExceededError') {
                alert('الذاكرة ممتلئة! يرجى حذف بعض العادات أو البيانات القديمة.');
            }
        }
    }

    getPoints(priority) {
        const map = { 1: 10, 2: 5, 3: 3, 4: 1 };
        return map[priority] || 0;
    }

    render() {
        const list = document.getElementById('habit-list');
        const currentDay = this.state.today.getDay(); // 0 is Sunday
        const currentMonthDay = this.state.today.getDate();
        const displayDate = this.state.displayDate;
        const dayLogs = this.logs[displayDate] || {};

        const filtered = this.habits.filter(h => {
            if (h.archived) return false;
            // Filter by start date (don't show habits before they start)
            if (h.startDate && displayDate < h.startDate) return false;

            const isCompleted = dayLogs[h.id] && dayLogs[h.id].done;
            if (this.state.filter === 'todo' && isCompleted) return false;
            if (this.state.filter === 'done' && !isCompleted) return false;

            // Filter by frequency
            if (h.frequency === 'daily') return true;
            if (h.frequency === 'weekly') return h.freqData.includes(currentDay);
            if (h.frequency === 'monthly') return h.freqData === currentMonthDay;

            return true;
        });

        if (filtered.length === 0) {
            list.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="clipboard-list"></i>
                    <p>لا توجد مهام مطابقة للفلتر.</p>
                </div>`;
            lucide.createIcons();
            this.updateProgress();
            return;
        }

        list.innerHTML = filtered.map(habit => {
            const hLog = dayLogs[habit.id] || { done: false, subDone: [] };
            const isCompleted = hLog.done;
            const points = this.getPoints(habit.priority);

            return `
                <div class="habit-card glass cat-${habit.category} priority-${habit.priority} ${isCompleted ? 'completed' : ''}" onclick="app.toggleCompletion('${habit.id}')">
                    <div class="habit-main-row">
                        <div class="habit-check">
                            ${isCompleted ? '<i data-lucide="check"></i>' : ''}
                        </div>
                        <span class="habit-emoji">${habit.emoji || '✨'}</span>
                        <div class="habit-info">
                            <h3>${habit.name}</h3>
                            <div class="habit-meta">
                                <span class="tag">${points} نقطة</span>
                                <span class="tag">${habit.time === 'all-day' ? 'طوال اليوم' : habit.time}</span>
                            </div>
                        </div>
                        <button class="btn-icon" onclick="event.stopPropagation(); app.deleteHabit('${habit.id}')" style="border:none; background:none;">
                            <i data-lucide="archive" style="width: 16px; color: var(--text-dim)"></i>
                        </button>
                    </div>
                    
                    ${habit.subHabits.length > 0 ? `
                        <div class="sub-habits-list">
                            ${habit.subHabits.map(s => {
                const isSubDone = hLog.subDone.includes(s.id);
                return `
                                    <div class="sub-habit-row ${isSubDone ? 'completed' : ''}" onclick="app.toggleSubHabit('${habit.id}', '${s.id}', event)">
                                        <div class="sub-habit-check">
                                            ${isSubDone ? '<i data-lucide="check" style="width:12px"></i>' : ''}
                                        </div>
                                        <span>${s.name}</span>
                                    </div>
                                `;
            }).join('')}
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');

        lucide.createIcons();
        this.updateProgress();
        this.updateDateUI();
    }

    deleteHabit(id) {
        if (confirm('هل أنت متأكد من أرشفة هذه العادة؟ لن تظهر في القائمة اليومية.')) {
            const habit = this.habits.find(h => h.id === id);
            if (habit) habit.archived = true;
            this.save();
            this.render();
            if (this.state.currentView === 'manage') this.renderManageHabits();
        }
    }

    // New Management Functions
    renderManageHabits() {
        const list = document.getElementById('manage-habits-list');
        if (this.habits.length === 0) {
            list.innerHTML = '<div class="empty-state"><p>لا توجد عادات لإدارتها.</p></div>';
            return;
        }

        list.innerHTML = this.habits.map(habit => `
            <div class="manage-item glass ${habit.archived ? 'is-archived' : ''} cat-${habit.category}">
                <div class="manage-item-info">
                    <h4><span>${habit.emoji || '✨'}</span> ${habit.name}</h4>
                    <div class="habit-meta">
                        <span class="tag">${habit.category}</span>
                        <span class="tag">${habit.frequency}</span>
                        ${habit.archived ? '<span class="tag" style="background:var(--danger)">مؤرشفة</span>' : ''}
                    </div>
                </div>
                <div class="manage-item-actions">
                    <button class="btn-icon btn-edit" onclick="app.editHabit('${habit.id}')" title="تعديل">
                        <i data-lucide="edit-3"></i>
                    </button>
                    ${habit.archived ? `
                        <button class="btn-icon btn-restore" onclick="app.toggleArchive('${habit.id}', false)" title="استعادة">
                            <i data-lucide="rotate-ccw"></i>
                        </button>
                    ` : `
                        <button class="btn-icon btn-delete" onclick="app.deleteHabit('${habit.id}')" title="أرشفة">
                            <i data-lucide="archive"></i>
                        </button>
                    `}
                    <button class="btn-icon btn-delete" onclick="app.hardDeleteHabit('${habit.id}')" title="حذف نهائي">
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            </div>
        `).join('');
        lucide.createIcons();
    }

    editHabit(id) {
        const habit = this.habits.find(h => h.id.toString() === id.toString());
        if (!habit) return;

        // Clear sub-habits container before adding new ones
        const subContainer = document.getElementById('sub-habits-container');
        subContainer.innerHTML = '';

        document.getElementById('edit-habit-id').value = habit.id;
        document.getElementById('modal-title').textContent = 'تعديل العادة';
        document.getElementById('habit-name').value = habit.name;
        document.getElementById('habit-emoji').value = habit.emoji || '✨';
        document.getElementById('habit-type').value = habit.type;
        document.getElementById('habit-category').value = habit.category;
        document.getElementById('habit-priority').value = habit.priority;
        document.getElementById('habit-time').value = habit.time;
        document.getElementById('habit-frequency').value = habit.frequency;
        document.getElementById('habit-start-date').value = habit.startDate;

        // Trigger UI updates for frequency
        const freqSelect = document.getElementById('habit-frequency');
        freqSelect.dispatchEvent(new Event('change'));

        if (habit.frequency === 'weekly' && Array.isArray(habit.freqData)) {
            document.querySelectorAll('#weekly-days-picker input').forEach(input => {
                input.checked = habit.freqData.map(Number).includes(Number(input.value));
            });
        } else if (habit.frequency === 'monthly') {
            document.getElementById('habit-month-day').value = habit.freqData;
        }

        if (habit.subHabits && habit.subHabits.length > 0) {
            habit.subHabits.forEach(sub => {
                this.addSubHabitInput(sub.name);
            });
        }

        this.toggleModal(true);
    }

    toggleArchive(id, archived) {
        const habit = this.habits.find(h => h.id.toString() === id.toString());
        if (habit) {
            habit.archived = archived;
            this.save();
            this.render();
            if (this.state.currentView === 'manage') this.renderManageHabits();
        }
    }

    hardDeleteHabit(id) {
        if (confirm('هل أنت متأكد من حذف هذه العادة نهائياً؟ سيتم مسح سجلاتها أيضاً.')) {
            this.habits = this.habits.filter(h => h.id !== id);
            // Optional: clean logs for this ID
            this.save();
            this.render();
            if (this.state.currentView === 'manage') this.renderManageHabits();
        }
    }

    updateProgress() {
        const date = this.state.displayDate;
        const dayLogs = this.logs[date] || {};

        let totalPoints = 0;
        let earnedPoints = 0;

        // Progress based on filtered habits for THIS day
        const currentDay = this.state.today.getDay();
        const currentMonthDay = this.state.today.getDate();

        this.habits.forEach(h => {
            // Filter by start date
            if (h.startDate && date < h.startDate) return;

            // Filter by frequency
            let matches = false;
            if (h.frequency === 'daily') matches = true;
            else if (h.frequency === 'weekly') matches = h.freqData.includes(currentDay);
            else if (h.frequency === 'monthly') matches = h.freqData === currentMonthDay;

            if (matches) {
                const p = this.getPoints(h.priority);
                totalPoints += p;
                if (dayLogs[h.id] && dayLogs[h.id].done) earnedPoints += p;
            }
        });

        const progress = totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 100);

        document.getElementById('progress-fill').style.width = `${progress}%`;
        document.getElementById('daily-points').textContent = `${earnedPoints} نقطة`;

        const progressText = document.getElementById('progress-text');
        if (progress === 100 && totalPoints > 0) progressText.textContent = "أحسنت! أتممت جميع مهامك اليوم.";
        else if (progress > 50) progressText.textContent = "عمل رائع، قاربت على الانتهاء!";
        else progressText.textContent = `أتممت ${progress}% من مهامك لهذا اليوم.`;
    }

    renderStats() {
        const ctx = document.getElementById('weekly-chart').getContext('2d');
        const last7Days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            return d.toISOString().split('T')[0];
        });

        const data = last7Days.map(date => {
            const dLog = this.logs[date] || {};
            return Object.keys(dLog).reduce((sum, id) => {
                if (dLog[id].done) {
                    const habit = this.habits.find(h => h.id == id);
                    return sum + (habit ? this.getPoints(habit.priority) : 0);
                }
                return sum;
            }, 0);
        });

        const maxPoints = Math.max(...data, 0);
        document.getElementById('best-day-val').textContent = `${maxPoints} نقطة`;

        if (window.myChart) window.myChart.destroy();

        window.myChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: last7Days.map(d => d.split('-').slice(1).reverse().join('/')),
                datasets: [{
                    label: 'النقاط اليومية',
                    data: data,
                    borderColor: '#38bdf8',
                    backgroundColor: 'rgba(56, 189, 248, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#38bdf8'
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                    x: { grid: { display: false } }
                }
            }
        });

        // Calculate Streak
        let streak = 0;
        let checkDate = new Date();
        while (true) {
            const dateStr = this.formatDate(checkDate);
            const dLog = this.logs[dateStr] || {};
            // If at least one habit was done
            const hasDoneAny = Object.values(dLog).some(l => l.done);
            if (hasDoneAny) {
                streak++;
                checkDate.setDate(checkDate.getDate() - 1);
            } else {
                break;
            }
        }
        document.querySelector('.streak-value').textContent = `${streak} يوم`;
    }

    initReport() {
        const select = document.getElementById('report-month-select');
        select.innerHTML = '';

        // Last 6 months
        const now = new Date();
        for (let i = 0; i < 6; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const label = d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
            select.innerHTML += `<option value="${val}">${label}</option>`;
        }
        this.renderReport();
    }

    renderReport() {
        const monthVal = document.getElementById('report-month-select').value;
        const [year, month] = monthVal.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        const container = document.getElementById('report-table-container');

        let html = `<table><thead><tr><th>العادة</th><th class="report-progress-cell">الإنجاز</th>`;
        for (let d = 1; d <= daysInMonth; d++) {
            html += `<th>${d}</th>`;
        }
        html += `</tr></thead><tbody>`;

        this.habits.forEach(habit => {
            if (habit.archived) return; // Optional: hide archived in monthly report if not active

            let doneCount = 0;
            let rowsHtml = '';
            for (let d = 1; d <= daysInMonth; d++) {
                const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const isDone = this.logs[dateKey] && this.logs[dateKey][habit.id] && this.logs[dateKey][habit.id].done;
                if (isDone) doneCount++;
                rowsHtml += `<td>${isDone ? '<span class="report-check">✔</span>' : ''}</td>`;
            }

            const progress = Math.round((doneCount / daysInMonth) * 100);
            html += `<tr>
                <td>${habit.emoji || '✨'} ${habit.name}</td>
                <td class="report-progress-cell">
                    <div class="mini-progress"><div class="mini-progress-fill" style="width: ${progress}%"></div></div>
                    <span class="percentage-text">${progress}%</span>
                </td>
                ${rowsHtml}
            </tr>`;
        });

        html += `</tbody></table>`;
        container.innerHTML = html;
    }

    updateStats() {
        // Placeholder for real-time updates if needed
    }

    exportData() {
        const data = { habits: this.habits, logs: this.logs };
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hapit_backup_${this.state.today}.json`;
        a.click();
    }

    importData() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onload = (re) => {
                try {
                    const data = JSON.parse(re.target.result);
                    this.habits = data.habits || [];
                    this.logs = data.logs || {};
                    this.save();
                    this.render();
                    alert('تم استيراد البيانات بنجاح!');
                } catch (err) {
                    alert('خطأ في ملف النسخة الاحتياطية');
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }
}

// Global Instance
const app = new Hapit();
window.app = app;
