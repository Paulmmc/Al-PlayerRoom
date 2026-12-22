<template>
  <view class="screen" :class="motionClass" :style="screenStyle">
    <NavMenu title="游玩排期" current="schedule" />
    <view class="page">
      <scroll-view class="list" scroll-y :scroll-top="scrollTop" :scroll-with-animation="listSmooth" :scroll-into-view="scrollTarget" @scroll="onScroll">
        <view class="sheet">
          <view class="controls">
            <SlidePick :options="views" :value="view" v-bind="pickColors" @pick="switchView" />
            <view class="date-nav">
              <template v-if="view === 'week'">
                <button class="arrow" aria-label="上一周" @click="shiftWeek(-7)">‹</button>
                <picker mode="date" :value="dateInputText(selectedDay)" @change="selectDate($event.detail.value)"><view class="month">{{ monthLabel }}</view></picker>
                <button class="arrow" aria-label="下一周" @click="shiftWeek(7)">›</button>
              </template>
              <picker v-else class="jump" mode="date" :value="dateInputText(today)" @change="jumpDate($event.detail.value)"><view>选日期</view></picker>
              <button class="today" @click="goToday">今天</button>
              <button class="today" @click="openYear">全年</button>
            </view>
            <view v-if="view === 'week'" class="week">
              <view v-for="day in weekDays" :key="day" class="week-day" :class="{ selected: day === selectedDay }" @click="selectDay(day)">
                <text class="weekday">{{ weekdays[(new Date(day).getDay() + 6) % 7] }}</text>
                <text class="day-number" :class="{ 'is-today': day === today }">{{ new Date(day).getDate() }}</text>
                <text class="day-count">{{ counts.get(day) || '—' }}</text>
              </view>
            </view>
            <SlidePick :options="filters" :value="filter" v-bind="pickColors" @pick="setFilter" />
            <text v-if="view === 'all'" class="load-summary">待玩 · 今天 {{ loadSummary.todayOpen }} 条 · 之后 {{ loadSummary.futureOpen }} 条</text>
          </view>
          <view class="list-content" :class="[dayMotion, listCue]">
            <ScheduleDay
              v-for="day in visibleDays"
              :key="day"
              :day-id="dayId(day)"
              :label="dayLabel(day)"
              :rows="rowsOn(day)"
              v-bind="dayState"
              @open="openGame"
              @remove="remove"
              @date="changeDate"
              @task="toggleTask"
              @menu="taskMenu"
              @remove-task="deleteTask"
              @edit-text="beginEdit"
              @editor-input="setEditorText"
              @save-edit="saveEdit"
              @cancel-edit="cancelEdit"
              @compose="beginCompose"
              @composer-input="setComposerText"
              @submit="submitCompose"
              @cancel="cancelCompose"
              @play="markPlayed"
              :cards-motion="!listCue"
            />
            <view v-if="view === 'week' && !rowsOn(selectedDay).length" class="empty">
              <text>{{ weekEmpty }}</text>
              <button v-if="!counts.get(selectedDay)" class="link" @click="openCreate">安排游玩</button>
            </view>
            <template v-if="view === 'all'">
              <text v-if="!upcoming.length" class="empty">{{ emptyUpcoming }}</text>
              <button v-if="upcoming.length > futureLimit" class="load" @click="futureLimit += 14">加载更多</button>
              <view id="future-end" />
              <button v-if="past.length" id="history-heading" class="history" @click="historyOpen = !historyOpen">之前的安排 {{ pastCount }} {{ historyOpen ? '⌃' : '⌄' }}</button>
              <template v-if="historyOpen">
                <ScheduleDay
                  v-for="day in historyDays"
                  :key="day"
                  :day-id="dayId(day)"
                  :label="dayLabel(day)"
                  :rows="rowsOn(day)"
                  v-bind="dayState"
                  @open="openGame"
                  @remove="remove"
                  @date="changeDate"
                  @task="toggleTask"
                  @menu="taskMenu"
                  @remove-task="deleteTask"
                  @edit-text="beginEdit"
                  @editor-input="setEditorText"
                  @save-edit="saveEdit"
                  @cancel-edit="cancelEdit"
                  @compose="beginCompose"
                  @composer-input="setComposerText"
                  @submit="submitCompose"
                  @cancel="cancelCompose"
                  @play="markPlayed"
                  :cards-motion="!listCue"
                />
                <button v-if="past.length > pastLimit" class="load" @click="pastLimit += 14">加载更多历史安排</button>
                <view id="history-end" />
              </template>
            </template>
            <button v-if="view === 'week' && pastOpenCount" class="history" @click="showPastOpen">过去未玩的安排 {{ pastOpenCount }}　›</button>
          </view>
        </view>
      </scroll-view>
    </view>
    <BackTop :distance="scrolled" :raised="!!undo" @top="backToTop" />
    <button class="fab" :class="{ still: quietMotion }" @click="openCreate">＋ 排一期</button>
    <view v-if="undo" class="undo"><text>{{ undo.text }}</text><button @click="undoLast">撤销</button></view>
    <PlanSheet v-if="sheet" ref="planSheet" :initial-date="sheet.at" :game-id="sheet.gameId" @close="sheet = null" @saved="saved" />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue';
import { onBackPress, onHide, onLoad, onShow } from '@dcloudio/uni-app';
import BackTop from '../../components/BackTop.vue';
import NavMenu from '../../components/NavMenu.vue';
import SlidePick from '../../components/SlidePick.vue';
import PlanSheet from '../../components/PlanSheet.vue';
import ScheduleDay from '../../components/ScheduleDay.vue';
import { isStoredGame } from '../../composables/usePlanRangeForm';
import { useCue, quietMotion } from '../../composables/useMotion';
import { scrollAreaToTop } from '../../composables/usePageOffset';
import { useRootPageMotion } from '../../composables/useRootPageMotion';
import { addPlanTask, dateInputText, listMyGames, localMidnight, newerPlanFirst, parseDateInput, reloadFromStorage, removePlanTask, removePlayPlan, reschedulePlayPlan, restorePlayPlan, setPlanPlayed, setPlanTask, updatePlanTaskText } from '../../services/catalog';
import { appearanceTheme } from '../../services/appearance';
import { isSealed, sealedPlanMessage } from '../../services/seal';
import { scheduleLoadSummary } from '../../services/play-summary';
import { consumeCreateDay, consumeWeekDay } from '../../services/schedule-intent';
import type { Game, PlanTask, PlayPlan } from '../../types/catalog';

type Composer = { text: string; key: string; saving: boolean };
type Editor = { taskId: string; text: string; saving: boolean };
type Row = { game: Game; plan: PlayPlan };
type View = 'week' | 'all';

const { cue: dayMotion, play: slideDay } = useCue();
const { cue: listCue, play: playList } = useCue();
const { cue: completedPlan, play: celebrate, clear: stopCelebration } = useCue();
const { cue: addedPlan, play: highlightAdded, clear: stopHighlight } = useCue();
let visit = 0;
const latestCompletion = new Map<string, symbol>();
function completionCheck(row: Row) {
  const when = visit;
  const operation = Symbol();
  latestCompletion.set(row.plan.id, operation);
  const hadOpen = row.plan.tasks?.some(task => !task.done);
  if (completedPlan.value === row.plan.id) stopCelebration();
  return (game: Game) => {
    if (latestCompletion.get(row.plan.id) !== operation) return;
    latestCompletion.delete(row.plan.id);
    const updated = game.plans?.find(plan => plan.id === row.plan.id);
    if (!hadOpen || hidden || when !== visit || !updated?.tasks?.length || updated.tasks.some(task => !task.done)) return;
    if (view.value === 'week' && selectedDay.value !== updated.at) return;
    if (rowsOn(updated.at).some(item => item.plan.id === updated.id)) celebrate(updated.id, 400);
  };
}
const { motionClass } = useRootPageMotion('schedule');
const theme = appearanceTheme;
const screenStyle = computed(() => {
  const look = theme.value;
  return {
    background: look.pageBg,
    '--page': look.pageBg,
    '--card': look.cardBg,
    '--text': look.text,
    '--muted': look.muted,
    '--accent': look.accent,
    '--on-accent': look.tabActiveText,
    '--track': look.tabBg,
    '--nest': look.nestBg,
    '--done': look.doneText,
  };
});
const pickColors = computed(() => ({ track: theme.value.tabBg, thumb: theme.value.tabActiveBg, active: theme.value.tabActiveText, muted: theme.value.muted, accent: theme.value.accent }));
const views = [{ value: 'week', label: '按周' }, { value: 'all', label: '全部' }];
const filters = [{ value: 'all', label: '全部' }, { value: 'open', label: '未游玩' }, { value: 'played', label: '已游玩' }];
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const weekNames = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const view = ref<View>('week');
const filter = ref('all');
const today = ref(localMidnight());
const loadSummary = computed(() => scheduleLoadSummary(library.value, Date.now()));
const selectedDay = ref(today.value);
const library = ref<Game[]>([]);
const futureLimit = ref(14);
const pastLimit = ref(14);
const historyOpen = ref(false);
const scrollTop = ref(0);
const scrolled = ref(0);
const listSmooth = ref(false);
const scrollTarget = ref('');
const positions: Record<View, number> = { week: 0, all: 0 };
const sheet = ref<{
  at: number;
  gameId?: string;
  plan?: PlayPlan;
} | null>(null);
const playBusy = ref('');
const taskBusy = ref('');
const dateBusy = ref('');
const removing = ref('');
const composers = ref<Record<string, Composer>>({});
const editors = ref<Record<string, Editor>>({});
const dayState = computed(() => ({
  addedPlan: addedPlan.value,
  completedPlan: completedPlan.value,
  playBusyId: playBusy.value,
  taskBusyKey: taskBusy.value,
  dateBusyId: dateBusy.value,
  removingId: removing.value,
  composers: composers.value,
  editors: editors.value,
}));
const lanes = new Map<string, Promise<void>>();
const undo = ref<{
  text: string;
  kind: 'delete' | 'played';
  gameId: string;
  plan?: PlayPlan;
  planId?: string;
  played?: boolean;
} | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | undefined;
let hidden = false;
let detailDay: number | null = null;
const allRows = computed<Row[]>(() => library.value.flatMap((game) => (game.plans ?? []).map((plan) => ({ game, plan }))));
const counts = computed(() => {
  const map = new Map<number, number>();
  for (const row of allRows.value)
    map.set(row.plan.at, (map.get(row.plan.at) ?? 0) + 1);
  return map;
});
const grouped = computed(() => {
  const map = new Map<number, Row[]>();
  for (const row of allRows.value) {
    if (filter.value === 'open' && row.plan.played)
      continue;
    if (filter.value === 'played' && !row.plan.played)
      continue;
    const list = map.get(row.plan.at) ?? [];
    list.push(row);
    map.set(row.plan.at, list);
  }
  for (const list of map.values())
    list.sort((a, b) => newerPlanFirst(a.plan.id, b.plan.id));
  return map;
});
const upcoming = computed(() => [...grouped.value.keys()].filter((day) => day >= today.value).sort((a, b) => a - b));
const past = computed(() => [...grouped.value.keys()].filter((day) => day < today.value).sort((a, b) => b - a));
const visibleDays = computed(() => view.value === 'week' ? [selectedDay.value] : upcoming.value.slice(0, futureLimit.value));
const historyDays = computed(() => past.value.slice(0, pastLimit.value));
const pastCount = computed(() => past.value.reduce((count, day) => count + rowsOn(day).length, 0));
const pastOpenCount = computed(() => allRows.value.filter((row) => row.plan.at < today.value && !row.plan.played).length);
const weekDays = computed(() => {
  const date = new Date(selectedDay.value);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => shiftDay(date.getTime(), index));
});
const monthLabel = computed(() => `${new Date(selectedDay.value).getFullYear()}年${new Date(selectedDay.value).getMonth() + 1}月`);
const weekEmpty = computed(() => counts.value.get(selectedDay.value) ? `这一天没有${filter.value === 'played' ? '已游玩' : '未游玩'}的安排` : '这一天还没有安排');
const emptyUpcoming = computed(() => filter.value === 'all' ? '今天和未来还没有安排' : `今天和未来没有${filter.value === 'played' ? '已游玩' : '未游玩'}的安排`);
function shiftDay(at: number, offset: number) {
  const date = new Date(at);
  date.setDate(date.getDate() + offset);
  return date.getTime();
}
function rowsOn(day: number) { return grouped.value.get(day) ?? []; }
function dayId(day: number) { return `day-${day}`; }
function dayLabel(day: number) {
  const date = new Date(day);
  const year = date.getFullYear() !== new Date(today.value).getFullYear() ? `${date.getFullYear()}年` : '';
  const prefix = day === today.value ? '今天 · ' : day === shiftDay(today.value, 1) ? '明天 · ' : '';
  const week = weekNames[(date.getDay() + 6) % 7];
  return `${prefix}${year}${date.getMonth() + 1}月${date.getDate()}日 · ${week}`;
}
function refresh() {
  const now = localMidnight();
  if (selectedDay.value === today.value)
    selectedDay.value = now;
  today.value = now;
  showFromCache();
  return reloadFromStorage().then(() => {
    library.value = listMyGames();
  });
}
function showFromCache() {
  library.value = listMyGames();
}
function writeTask(gameId: string, planId: string, taskId: string, done: boolean) {
  library.value = library.value.map((game) => {
    if (game.id !== gameId) return game;
    return {
      ...game,
      plans: (game.plans ?? []).map((plan) => plan.id === planId
        ? { ...plan, tasks: (plan.tasks ?? []).map((item) => item.id === taskId ? { ...item, done } : item) }
        : plan),
    };
  });
}
function writePlayed(gameId: string, planId: string, played: boolean, tasks?: { id: string; done: boolean }[]) {
  library.value = library.value.map((game) => {
    if (game.id !== gameId) return game;
    return {
      ...game,
      plans: (game.plans ?? []).map((plan) => {
        if (plan.id !== planId) return plan;
        const nextTasks = tasks
          ? (plan.tasks ?? []).map((item) => {
              const previous = tasks.find((task) => task.id === item.id);
              return previous ? { ...item, done: previous.done } : item;
            })
          : played
            ? (plan.tasks ?? []).map((item) => ({ ...item, done: true }))
            : plan.tasks;
        return { ...plan, played, tasks: nextTasks };
      }),
    };
  });
}
let holdScroll = false;
function onScroll(event: {
  detail: {
    scrollTop: number;
  };
}) {
  if (holdScroll) return;
  const top = event.detail.scrollTop;
  positions[view.value] = top;
  scrolled.value = top;
}
async function setScroll(top: number) {
  scrollTarget.value = '';
  scrollTop.value = positions[view.value];
  await nextTick();
  scrollTop.value = top;
}
async function scrollTo(id: string) {
  scrollTarget.value = '';
  await nextTick();
  scrollTarget.value = id;
}
async function switchView(value: string) {
  if (value !== 'week' && value !== 'all')
    return;
  if (value === view.value)
    return;
  view.value = value;
  await nextTick();
  setScroll(positions[value]);
}
async function backToTop() {
  const from = scrolled.value;
  holdScroll = true;
  scrolled.value = 0;
  if (!scrollAreaToTop('.list')) {
    listSmooth.value = !quietMotion.value;
    scrollTop.value = from || 1;
    await nextTick();
    scrollTop.value = 0;
  }
  setTimeout(() => {
    listSmooth.value = false;
    holdScroll = false;
  }, quietMotion.value ? 0 : 280);
}
function selectDay(day: number) {
  if (day !== selectedDay.value) slideDay(day > selectedDay.value ? 'pr-next' : 'pr-prev', 180);
  selectedDay.value = day;
  setScroll(0);
}
function selectDate(text: string) {
  const at = parseDateInput(text);
  if (Number.isFinite(at))
    selectDay(at);
}
function shiftWeek(offset: number) { selectDay(shiftDay(selectedDay.value, offset)); }
function setFilter(value: string) {
  if (value === filter.value) return;
  filter.value = value;
  futureLimit.value = 14;
  pastLimit.value = 14;
  if (!quietMotion.value) playList('pr-fade', 160);
  setScroll(0);
}
async function jumpDate(text: string) {
  const at = parseDateInput(text);
  if (!Number.isFinite(at))
    return;
  const isPast = at < today.value;
  if (isPast)
    historyOpen.value = true;
  const days = isPast ? [...past.value].reverse() : upcoming.value;
  const target = days.find((day) => day >= at);
  if (!grouped.value.has(at))
    uni.showToast({ title: '这一天没有符合筛选的安排', icon: 'none' });
  if (target != null) {
    if (isPast)
      pastLimit.value = Math.max(pastLimit.value, past.value.indexOf(target) + 1);
    else
      futureLimit.value = Math.max(futureLimit.value, upcoming.value.indexOf(target) + 1);
    await scrollTo(dayId(target));
  }
  else {
    if (isPast)
      pastLimit.value = past.value.length;
    else
      futureLimit.value = upcoming.value.length;
    await scrollTo(isPast ? 'history-end' : 'future-end');
  }
}
function openYear() {
  uni.navigateTo({ url: '/pages/schedule/year' });
}
function goToday() {
  refresh();
  if (view.value === 'week')
    selectDay(today.value);
  else
    jumpDate(dateInputText(today.value));
}
async function showPastOpen() {
  filter.value = 'open';
  view.value = 'all';
  historyOpen.value = true;
  await scrollTo('history-heading');
}
function openCreate() {
  refresh();
  sheet.value = { at: view.value === 'week' ? selectedDay.value : today.value };
}
function saved(message: string) {
  const creating = !sheet.value?.plan;
  const previous = new Set(allRows.value.map(row => row.plan.id));
  sheet.value = null;
  showFromCache();
  if (creating && !hidden) {
    const added = allRows.value.filter(row => !previous.has(row.plan.id));
    if (added.length === 1) highlightAdded(added[0].plan.id, 420);
  }
  uni.showToast({ title: creating && filter.value === 'played' ? '已加入排期，切换到全部或未游玩查看' : message, icon: 'none' });
}
function openGame(row: Row) {
  detailDay = row.plan.at;
  uni.navigateTo({ url: `/pages/game/detail?id=${row.game.id}` });
}
function rememberUndo(next: NonNullable<typeof undo.value>) {
  clearUndo();
  undo.value = next;
  undoTimer = setTimeout(clearUndo, 5000);
}
function planVersion(row: Row) {
  return library.value.find((game) => game.id === row.game.id)?.plans?.find((plan) => plan.id === row.plan.id)?.version ?? row.plan.version;
}
function enqueue(planId: string, work: () => Promise<void>) {
  const previous = lanes.get(planId) ?? Promise.resolve();
  const next = previous.then(work, work);
  lanes.set(planId, next.then(() => undefined, () => undefined));
  return next;
}
function failSave(result: string) {
  const title = result === 'sealed' ? sealedPlanMessage : result === 'conflict'
    ? '安排刚被改过，已重新载入'
    : result === 'too_many'
      ? '一次最多10项目标'
      : result === 'invalid'
        ? '目标不能为空，请删除这项目标'
        : result === 'duplicate'
          ? '这一天已经排过这款'
          : '保存失败';
  uni.showToast({ title, icon: 'none' });
  if (result === 'conflict')
    refresh();
}
function leavesView(from: number, to: number) {
  if (view.value === 'week')
    return to !== selectedDay.value;
  return (from < today.value) !== (to < today.value);
}
function dropComposer(planId: string) {
  if (!composers.value[planId])
    return;
  const next = { ...composers.value };
  delete next[planId];
  composers.value = next;
}
function dropEditor(planId: string) {
  if (!editors.value[planId])
    return;
  const next = { ...editors.value };
  delete next[planId];
  editors.value = next;
}
async function settleDraft(row: Row) {
  const draft = composers.value[row.plan.id];
  if (!draft)
    return true;
  if (!draft.text.trim()) {
    dropComposer(row.plan.id);
    return true;
  }
  const keep = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: '还有未添加的目标',
      confirmText: '添加',
      cancelText: '放弃',
      success: (result) => resolve(!!result.confirm),
      fail: () => resolve(false),
    });
  });
  if (!keep) {
    dropComposer(row.plan.id);
    return true;
  }
  return submitCompose(row);
}
function refuseSealed(row: Row) {
  if (!isSealed(row.game)) return false;
  uni.showToast({ title: sealedPlanMessage, icon: 'none' });
  return true;
}
function beginCompose(row: Row) {
  if (refuseSealed(row)) return;
  if ((row.plan.tasks?.length ?? 0) >= 10 || composers.value[row.plan.id])
    return;
  composers.value = {
    ...composers.value,
    [row.plan.id]: { text: '', key: `k-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, saving: false },
  };
  scrollTarget.value = `composer-${row.plan.id}`;
}
function setComposerText(row: Row, value: string) {
  const current = composers.value[row.plan.id];
  if (current)
    composers.value = { ...composers.value, [row.plan.id]: { ...current, text: value } };
}
function cancelCompose(row: Row) {
  dropComposer(row.plan.id);
}
async function submitCompose(row: Row) {
  const current = composers.value[row.plan.id];
  const text = current?.text.trim() ?? '';
  if (!current || !text || current.saving)
    return false;
  composers.value = { ...composers.value, [row.plan.id]: { ...current, saving: true } };
  let saved = false;
  await enqueue(row.plan.id, async () => {
    const result = await addPlanTask(row.game.id, row.plan.id, text, planVersion(row), current.key);
    if (isStoredGame(result)) {
      dropComposer(row.plan.id);
      showFromCache();
      saved = true;
      return;
    }
    composers.value = { ...composers.value, [row.plan.id]: { ...current, saving: false } };
    failSave(String(result));
  });
  return saved;
}
function beginEdit(row: Row, task: PlanTask) {
  if (refuseSealed(row)) return;
  editors.value = { ...editors.value, [row.plan.id]: { taskId: task.id, text: task.text, saving: false } };
}
function setEditorText(row: Row, value: string) {
  const current = editors.value[row.plan.id];
  if (current)
    editors.value = { ...editors.value, [row.plan.id]: { ...current, text: value } };
}
function cancelEdit(row: Row) {
  dropEditor(row.plan.id);
}
function saveEdit(row: Row) {
  const editor = editors.value[row.plan.id];
  if (!editor || editor.saving)
    return;
  if (!editor.text.trim()) {
    uni.showToast({ title: '目标不能为空，请删除这项目标', icon: 'none' });
    return;
  }
  editors.value = { ...editors.value, [row.plan.id]: { ...editor, saving: true } };
  return enqueue(row.plan.id, async () => {
    const result = await updatePlanTaskText(row.game.id, row.plan.id, editor.taskId, editor.text.trim(), planVersion(row));
    if (isStoredGame(result)) {
      dropEditor(row.plan.id);
      showFromCache();
      return;
    }
    editors.value = { ...editors.value, [row.plan.id]: { ...editor, saving: false } };
    failSave(String(result));
  });
}
function deleteTask(row: Row, task: PlanTask) {
  return enqueue(row.plan.id, async () => {
    const result = await removePlanTask(row.game.id, row.plan.id, task.id, planVersion(row));
    if (isStoredGame(result)) {
      if (editors.value[row.plan.id]?.taskId === task.id)
        dropEditor(row.plan.id);
      showFromCache();
      return;
    }
    failSave(String(result));
  });
}
function taskMenu(row: Row, task: PlanTask) {
  uni.showActionSheet({
    title: '目标操作',
    itemList: ['修改文字', '删除目标'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0)
        beginEdit(row, task);
      if (tapIndex === 1)
        deleteTask(row, task);
    },
  });
}
async function changeDate(row: Row, value: string) {
  if (refuseSealed(row)) return;
  const at = parseDateInput(value);
  if (!Number.isFinite(at) || at === row.plan.at || dateBusy.value === row.plan.id)
    return;
  if (!(await settleDraft(row)))
    return;
  const from = row.plan.at;
  dateBusy.value = row.plan.id;
  await enqueue(row.plan.id, async () => {
    const result = await reschedulePlayPlan(row.game.id, row.plan.id, at, planVersion(row));
    dateBusy.value = '';
    if (!isStoredGame(result)) {
      failSave(String(result));
      return;
    }
    showFromCache();
    if (leavesView(from, at)) {
      const date = new Date(at);
      uni.showToast({ title: `已移至${date.getMonth() + 1}月${date.getDate()}日`, icon: 'none' });
    }
  });
}
function toggleTask(row: Row, task: PlanTask) {
  const key = `${row.plan.id}:${task.id}`;
  if (taskBusy.value === key)
    return;
  const check = completionCheck(row);
  const nextDone = !task.done;
  taskBusy.value = key;
  writeTask(row.game.id, row.plan.id, task.id, nextDone);
  return enqueue(row.plan.id, async () => {
    const result = await setPlanTask(row.game.id, row.plan.id, task.id, nextDone, planVersion(row));
    taskBusy.value = '';
    if (isStoredGame(result)) {
      showFromCache();
      if (nextDone) check(result);
      return;
    }
    writeTask(row.game.id, row.plan.id, task.id, task.done);
    failSave(String(result));
  });
}
function playedNotice(played: boolean) {
  if (filter.value === 'open' && played) return '已移至已游玩';
  if (filter.value === 'played' && !played) return '已移至未游玩';
  return '';
}
function markPlayed(row: Row, played: boolean) {
  if (playBusy.value === row.plan.id || played === row.plan.played)
    return;
  const check = completionCheck(row);
  const previous = row.plan.played;
  const previousTasks = (row.plan.tasks ?? []).map((task) => ({ id: task.id, done: task.done }));
  playBusy.value = row.plan.id;
  writePlayed(row.game.id, row.plan.id, played);
  return enqueue(row.plan.id, async () => {
    const result = await setPlanPlayed(row.game.id, row.plan.id, played, planVersion(row));
    playBusy.value = '';
    if (!isStoredGame(result)) {
      writePlayed(row.game.id, row.plan.id, previous, previousTasks);
      failSave(String(result));
      return;
    }
    const notice = playedNotice(played);
    if (notice)
      rememberUndo({ text: notice, kind: 'played', gameId: row.game.id, planId: row.plan.id, played: previous });
    showFromCache();
    if (played) check(result);
  });
}
function clearUndo() {
  if (undoTimer)
    clearTimeout(undoTimer);
  undoTimer = undefined;
  undo.value = null;
}
async function remove(row: Row) {
  if (removing.value === row.plan.id)
    return;
  if (!(await settleDraft(row)))
    return;
  removing.value = row.plan.id;
  const removed = await removePlayPlan(row.game.id, row.plan.id);
  removing.value = '';
  if (!removed) {
    uni.showToast({ title: '删除失败', icon: 'none' });
    return;
  }
  dropComposer(row.plan.id);
  dropEditor(row.plan.id);
  rememberUndo({ text: '已删除安排', kind: 'delete', gameId: row.game.id, plan: { ...row.plan, tasks: [...(row.plan.tasks ?? [])] } });
  showFromCache();
}
async function undoLast() {
  const current = undo.value;
  if (!current)
    return;
  await reloadFromStorage();
  const result = current.kind === 'delete' && current.plan
    ? await restorePlayPlan(current.gameId, current.plan)
    : await setPlanPlayed(current.gameId, current.planId || '', current.played === true);
  if (isStoredGame(result)) {
    clearUndo();
    showFromCache();
    return;
  }
  const title = result === 'sealed' ? sealedPlanMessage : current.kind === 'delete'
    ? result === 'duplicate' ? '这一天已有安排，无法撤销' : result === 'failed' ? '保存失败' : '游戏已不存在，无法撤销'
    : '撤销失败';
  uni.showToast({ title, icon: 'none' });
}
onLoad((query) => {
  if (query?.gameId)
    sheet.value = { at: today.value, gameId: String(query.gameId) };
});
onShow(async () => {
  const landing = consumeWeekDay();
  const create = consumeCreateDay();
  await refresh();
  if (landing != null || create) {
    view.value = 'week';
    selectedDay.value = create?.day ?? landing ?? selectedDay.value;
    if (create) {
      const game = library.value.find(item => item.id === create.gameId && !isSealed(item));
      sheet.value = { at: create.day, gameId: game?.id };
    }
    hidden = false;
    detailDay = null;
    await nextTick();
    await setScroll(0);
    return;
  }
  if (hidden) {
    hidden = false;
    await nextTick();
    if (view.value === 'all' && detailDay != null && !grouped.value.has(detailDay)) {
      await jumpDate(dateInputText(detailDay));
    }
    else {
      await setScroll(positions[view.value]);
    }
    detailDay = null;
  }
});
onHide(() => { visit++; latestCompletion.clear(); stopHighlight(); stopCelebration(); hidden = true; sheet.value = null; composers.value = {}; editors.value = {}; clearUndo(); });
const planSheet = ref<{ back: () => void } | null>(null);
onBackPress(() => { if (!sheet.value)
  return false; planSheet.value?.back(); return true; });
onUnmounted(() => { visit++; clearUndo(); });
</script>

<style scoped>
.screen {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  color: var(--text);
  overflow: hidden;
}

.page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--page);
}

.controls {
  padding: 24rpx 28rpx 12rpx;
}

button {
  margin: 0;
  padding: 12rpx 20rpx;
  background: transparent;
  color: var(--accent);
  line-height: 1.5;
  border-radius: 16rpx;
  font-size: 26rpx;
}

button::after {
  border: none;
}

.date-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 24rpx 0;
}

.month {
  font-size: 30rpx;
  font-weight: 700;
  color: var(--text);
}

.arrow {
  font-size: 44rpx;
  color: var(--text);
  padding: 0 12rpx;
}

.load-summary {
  display: block;
  margin: 8rpx 0 12rpx;
  color: var(--muted);
  font-size: 24rpx;
}

.today {
  border: 1px solid var(--accent);
  padding: 6rpx 20rpx;
}

.jump {
  flex: 1;
  font-size: 28rpx;
  color: var(--muted);
  padding: 10rpx 18rpx;
  background: var(--card);
  border-radius: 14rpx;
}

.week {
  display: flex;
  gap: 6rpx;
  margin-bottom: 26rpx;
}

.week-day {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  padding: 12rpx 0;
  border-radius: 20rpx;
  font-size: 24rpx;
}

.weekday, .day-count {
  color: var(--muted);
  font-size: 22rpx;
}

.day-number {
  font-weight: 700;
  font-size: 30rpx;
}

.is-today {
  text-decoration: underline;
  text-underline-offset: 5rpx;
}

.week-day.selected {
  background: var(--accent);
  color: var(--on-accent);
}

.selected .weekday, .selected .day-count {
  color: var(--on-accent);
}

.list {
  flex: 1;
  height: 0;
  min-height: 0;
}

.list :deep(.uni-scroll-view) {
  scrollbar-gutter: stable;
}

.sheet {
  width: 100%;
}

.list-content {
  padding: 0 28rpx calc(180rpx + env(safe-area-inset-bottom));
}

.empty {
  display: block;
  text-align: center;
  padding: 48rpx 12rpx;
  font-size: 26rpx;
  color: var(--muted);
}

.history {
  width: 100%;
  text-align: left;
  background: var(--card);
  color: var(--text);
  margin: 24rpx 0;
  padding: 22rpx;
}

.load {
  width: 100%;
  color: var(--muted);
  padding: 24rpx;
}

.link {
  margin-top: 20rpx;
}

.fab {
  position: fixed;
  z-index: 20;
  right: 28rpx;
  bottom: calc(28rpx + env(safe-area-inset-bottom));
  border-radius: 999rpx;
  padding: 20rpx 28rpx;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 700;
  box-shadow: 0 12rpx 28rpx rgba(0,0,0,.28);
  transition: transform 160ms ease-out;
}

.fab:active {
  transform: scale(.92);
  animation: none;
}

.undo {
  position: fixed;
  z-index: 100;
  bottom: calc(132rpx + env(safe-area-inset-bottom));
  left: 28rpx;
  right: 28rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 24rpx;
  background: var(--card);
  color: var(--text);
  border-radius: 20rpx;
  box-shadow: 0 8rpx 28rpx rgba(0,0,0,.2);
  font-size: 26rpx;
}

.fab.still:active { transform: none; opacity: .78; }
</style>
