import React, { useState, useEffect, useCallback, lazy, Suspense, useRef } from 'react';
import api from './lib/api';
import html2canvas from 'html2canvas';

const ExplorationMap = lazy(() => import('./components/ExplorationMap'));
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Container,
  Grid,
  Card,
  CardContent,
  Box,
  Tabs,
  Tab,
  TextField,
  Paper,
  Chip,
  Avatar,
  Divider,
  LinearProgress,
  Rating,
  Snackbar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Stack,
  Link,
  ThemeProvider,
  createTheme,
  CssBaseline,
} from '@mui/material';
import 'leaflet/dist/leaflet.css';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0a1f44' },
    secondary: { main: '#00b4d8' },
    background: { default: '#e8eef7', paper: 'rgba(255,255,255,0.92)' },
  },
  typography: {
    fontFamily: '"Outfit","Noto Sans SC",system-ui,sans-serif',
    h4: { fontWeight: 700 },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 600 },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(10,31,68,0.08)',
          boxShadow: '0 12px 40px rgba(10,31,68,0.08)',
        },
      },
    },
  },
});

const BOSS_TYPES = ['严肃型', '感性型', '利益导向型'];
const TRAVEL_STYLES = ['特种兵打卡', '慵懒躺平', '吃货扫街', '文艺看展'];

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

function parseAiPlanToDays(text) {
  if (!text?.trim()) return [];
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const days = [];
  let current = null;
  for (const line of lines) {
    if (/第\d+天/.test(line)) {
      if (current) days.push(current);
      current = { id: uid(), day: days.length + 1, title: line.replace(/：$/, ''), items: [] };
    } else if (current) {
      if (/^[-–]\s/.test(line)) {
        const rest = line.replace(/^[-–]\s*/, '');
        current.items.push({
          id: uid(),
          time: '—',
          title: rest.slice(0, 160),
          desc: '',
          type: '其他',
        });
      } else {
        const m = line.match(/^(.+?)[:：]\s*(.+)$/);
        if (m) {
          current.items.push({
            id: uid(),
            time: '全天',
            title: m[1].slice(0, 80),
            desc: m[2],
            type: '其他',
          });
        } else {
          current.items.push({
            id: uid(),
            time: '—',
            title: line.slice(0, 160),
            desc: '',
            type: '其他',
          });
        }
      }
    }
  }
  if (current) days.push(current);
  if (!days.length) {
    return [
      {
        id: uid(),
        day: 1,
        title: 'AI 行程',
        items: [{ id: uid(), time: '—', title: '规划摘要', desc: text, type: '其他' }],
      },
    ];
  }
  return days.map((d, i) => ({ ...d, day: i + 1 }));
}

const defaultItinerary = () => [
  {
    id: uid(),
    day: 1,
    title: '第 1 天',
    items: [
      {
        id: uid(),
        time: '09:00',
        title: '抵达机场',
        desc: '上海浦东国际机场',
        type: '交通',
        lat: 31.1443,
        lng: 121.8083,
      },
      {
        id: uid(),
        time: '10:30',
        title: '入住酒店',
        desc: '外滩附近高星酒店（联盟 CPS 示意）',
        type: '住宿',
        lat: 31.2397,
        lng: 121.4998,
        otaLink: 'https://example.com/ota?ref=demo-hotel',
      },
      {
        id: uid(),
        time: '14:00',
        title: '市区游览',
        desc: '外滩 · 南京东路 · 豫园',
        type: '景点',
        lat: 31.2397,
        lng: 121.4998,
        ticketLink: 'https://example.com/tickets',
      },
    ],
  },
  {
    id: uid(),
    day: 2,
    title: '第 2 天',
    items: [
      {
        id: uid(),
        time: '09:00',
        title: '博物馆线',
        desc: '上海博物馆 — 人民广场',
        type: '景点',
        lat: 31.2288,
        lng: 121.4753,
        ticketLink: 'https://example.com/daytour',
      },
      {
        id: uid(),
        time: '12:30',
        title: '本帮美食',
        desc: '小笼包 / 生煎 扫街',
        type: '美食',
        lat: 31.22,
        lng: 121.48,
      },
    ],
  },
  {
    id: uid(),
    day: 3,
    title: '第 3 天',
    items: [
      {
        id: uid(),
        time: '10:00',
        title: '购物散步',
        desc: '新天地 — 淮海路',
        type: '购物',
        lat: 31.22,
        lng: 121.475,
      },
      {
        id: uid(),
        time: '14:00',
        title: '返程',
        desc: '浦东机场',
        type: '交通',
        lat: 31.1443,
        lng: 121.8083,
      },
    ],
  },
];

function LoadingButton({ loading, children, ...props }) {
  return (
    <Button disabled={loading || props.disabled} {...props}>
      {loading ? (
        <Stack direction="row" alignItems="center" spacing={1} justifyContent="center" sx={{ width: '100%' }}>
          <CircularProgress color="inherit" size={18} />
          <span>{children}</span>
        </Stack>
      ) : (
        children
      )}
    </Button>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState(0);
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mapLoading, setMapLoading] = useState(false);
  const [subscribeLoading, setSubscribeLoading] = useState(false);
  const [departureCity, setDepartureCity] = useState('北京');
  const [budget, setBudget] = useState(1000);
  const [mapData, setMapData] = useState([]);
  const [subscribeForm, setSubscribeForm] = useState({
    email: '',
    departureCity: '',
    budget: '',
    region: '',
    period: '',
    frequency: '发现即推送',
  });
  const [aiForm, setAiForm] = useState({
    leaveNote: { bossType: '严肃型', flightId: '', result: '' },
    tripPlan: { flightId: '', travelStyle: '特种兵打卡', result: '' },
  });
  const [aiLoading, setAiLoading] = useState({ leaveNote: false, tripPlan: false });
  const [alertHistory, setAlertHistory] = useState([]);
  const [alertLoading, setAlertLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [flightDialog, setFlightDialog] = useState({ open: false, flight: null });
  const [itinerarySubTab, setItinerarySubTab] = useState(0);
  const [itineraryDays, setItineraryDays] = useState(defaultItinerary);
  const [itineraryTitle, setItineraryTitle] = useState('上海 3 天行程');
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    dayIndex: 0,
    time: '10:00',
    title: '',
    desc: '',
    type: '景点',
  });
  const [subscriptions, setSubscriptions] = useState([]);
  const [editSub, setEditSub] = useState(null);
  const [llmConfigured, setLlmConfigured] = useState(null);
  const [llmEndpoint, setLlmEndpoint] = useState('');
  const [chatEngine, setChatEngine] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const itineraryRef = useRef(null);

  const showSnackbar = (message, severity = 'success') => setSnackbar({ open: true, message, severity });

  const fetchSubscriptions = useCallback(async () => {
    try {
      const { data } = await api.get('/api/subscriptions');
      setSubscriptions(data.subscriptions || []);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchAiStatus = useCallback(async () => {
    try {
      const { data } = await api.get('/api/ai/status');
      setLlmConfigured(!!data.llm_configured);
      setLlmEndpoint(data.llm_base_url || '');
      setChatEngine(data.chat_engine || '');
    } catch {
      setLlmConfigured(false);
      setLlmEndpoint('');
      setChatEngine('');
    }
  }, []);

  const fetchFlights = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/api/flights');
      setFlights(data.flights || []);
    } catch (e) {
      console.error(e);
      showSnackbar('加载航班失败，请确认后端已启动', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMapData = async () => {
    setMapLoading(true);
    try {
      const { data } = await api.get('/api/map-data', {
        params: { departure_city: departureCity, budget: Number(budget) || 0 },
      });
      setMapData(data.map_data || []);
      if (!(data.map_data || []).length) {
        showSnackbar('该条件下暂无目的地，请放宽预算或更换出发地', 'warning');
      }
    } catch (e) {
      console.error(e);
      showSnackbar('地图数据加载失败', 'error');
    } finally {
      setMapLoading(false);
    }
  };

  const fetchAlertHistory = async () => {
    setAlertLoading(true);
    try {
      const { data } = await api.get('/api/alert-history');
      setAlertHistory(data.alerts || []);
    } catch (e) {
      console.error(e);
    } finally {
      setAlertLoading(false);
    }
  };

  useEffect(() => {
    fetchFlights();
  }, [fetchFlights]);

  useEffect(() => {
    fetchMapData();
    fetchAlertHistory();
    fetchAiStatus();
  }, []);

  useEffect(() => {
    if (activeTab === 3) fetchSubscriptions();
  }, [activeTab, fetchSubscriptions]);

  useEffect(() => {
    if (activeTab === 4 || activeTab === 5) fetchAiStatus();
  }, [activeTab, fetchAiStatus]);

  const openFlightById = async (flightId) => {
    if (!flightId) return;
    try {
      const { data } = await api.get(`/api/flights/${flightId}`);
      setFlightDialog({ open: true, flight: data });
    } catch {
      showSnackbar('未找到对应航班', 'error');
    }
  };

  const handleSubscribeChange = (e) => {
    const { name, value } = e.target;
    setSubscribeForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubscribeSubmit = async (e) => {
    e.preventDefault();
    setSubscribeLoading(true);
    try {
      await api.post('/api/subscribe', {
        email: subscribeForm.email,
        departure_city: subscribeForm.departureCity,
        budget: parseFloat(subscribeForm.budget),
        region: subscribeForm.region,
        period: subscribeForm.period,
        frequency: subscribeForm.frequency,
      });
      await fetchSubscriptions();
      showSnackbar('订阅成功，将按频率向邮箱推送特价');
      setSubscribeForm({
        email: '',
        departureCity: '',
        budget: '',
        region: '',
        period: '',
        frequency: '发现即推送',
      });
    } catch (error) {
      console.error(error);
      showSnackbar('订阅失败，请检查网络与表单', 'error');
    } finally {
      setSubscribeLoading(false);
    }
  };

  const handleGenerateLeaveNote = async () => {
    if (!aiForm.leaveNote.flightId) {
      showSnackbar('请选择航班', 'warning');
      return;
    }
    setAiLoading((p) => ({ ...p, leaveNote: true }));
    try {
      const { data } = await api.post('/api/ai/leave-note', {
        boss_type: aiForm.leaveNote.bossType,
        flight_id: Number(aiForm.leaveNote.flightId),
      });
      setAiForm((prev) => ({
        ...prev,
        leaveNote: { ...prev.leaveNote, result: data.leave_note },
      }));
      showSnackbar('请假文案已生成');
    } catch (e) {
      console.error(e);
      showSnackbar('生成失败', 'error');
    } finally {
      setAiLoading((p) => ({ ...p, leaveNote: false }));
    }
  };

  const handleGenerateTripPlan = async () => {
    if (!aiForm.tripPlan.flightId) {
      showSnackbar('请选择航班', 'warning');
      return;
    }
    setAiLoading((p) => ({ ...p, tripPlan: true }));
    try {
      const { data } = await api.post('/api/ai/trip-plan', {
        flight_id: Number(aiForm.tripPlan.flightId),
        travel_style: aiForm.tripPlan.travelStyle,
      });
      const plan = data.trip_plan?.plan ?? '';
      setAiForm((prev) => ({
        ...prev,
        tripPlan: { ...prev.tripPlan, result: plan },
      }));
      showSnackbar('行程规划已生成，可一键写入行程单');
    } catch (e) {
      console.error(e);
      showSnackbar('生成失败', 'error');
    } finally {
      setAiLoading((p) => ({ ...p, tripPlan: false }));
    }
  };

  const handleAiChange = (section, field, value) => {
    setAiForm((prev) => ({
      ...prev,
      [section]: { ...prev[section], [field]: value },
    }));
  };

  const syncAiToItinerary = () => {
    const days = parseAiPlanToDays(aiForm.tripPlan.result);
    if (!days.length) {
      showSnackbar('请先生成 AI 行程', 'warning');
      return;
    }
    setItineraryDays(days);
    const f = flights.find((x) => String(x.id) === String(aiForm.tripPlan.flightId));
    setItineraryTitle(f ? `${f.arrival_city} · AI 行程单` : 'AI 动态行程单');
    setActiveTab(6);
    showSnackbar('已写入行程单（时间轴），可在地图视图查看动线');
  };

  const addItineraryDay = () => {
    setItineraryDays((days) => [
      ...days,
      { id: uid(), day: days.length + 1, title: `第 ${days.length + 1} 天：新日程`, items: [] },
    ]);
    showSnackbar('已增加一天，可修改上方「每日主题」文案');
  };

  const removeItineraryDay = (idx) => {
    setItineraryDays((days) => {
      if (days.length <= 1) {
        showSnackbar('至少保留一天', 'warning');
        return days;
      }
      return days
        .filter((_, i) => i !== idx)
        .map((d, i) => ({ ...d, day: i + 1 }));
    });
  };

  const setDayTitle = (idx, title) => {
    setItineraryDays((days) => days.map((d, i) => (i === idx ? { ...d, title } : d)));
  };

  const addItineraryItem = () => {
    if (!addForm.title.trim()) {
      showSnackbar('请填写标题', 'warning');
      return;
    }
    setItineraryDays((days) => {
      const copy = days.map((d) => ({
        ...d,
        items: d.items.map((i) => ({ ...i })),
      }));
      const day = copy[addForm.dayIndex] || copy[0];
      if (!day) return days;
      day.items.push({
        id: uid(),
        time: addForm.time,
        title: addForm.title,
        desc: addForm.desc,
        type: addForm.type,
      });
      return copy;
    });
    setAddOpen(false);
    setAddForm((f) => ({ ...f, title: '', desc: '' }));
    showSnackbar('已添加行程节点');
  };

  const removeItineraryItem = (dayIdx, itemId) => {
    setItineraryDays((days) => {
      const copy = days.map((d, i) =>
        i === dayIdx ? { ...d, items: d.items.filter((it) => it.id !== itemId) } : d,
      );
      return copy;
    });
  };

  const revalidateAlerts = async () => {
    try {
      const { data } = await api.post('/api/alert-history/revalidate-all');
      setAlertHistory(data.alerts || []);
      showSnackbar('已刷新推送价格有效性（示意校验）');
    } catch (e) {
      console.error(e);
      showSnackbar('刷新失败', 'error');
    }
  };

  const exportItineraryJson = () => {
    const blob = new Blob([JSON.stringify({ title: itineraryTitle, days: itineraryDays }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'itinerary.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showSnackbar('已导出行程 JSON');
  };

  const sharePoster = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(`${itineraryTitle} ${url}`);
      showSnackbar('行程标题与页面链接已复制，可粘贴到小红书/朋友圈');
    } catch {
      showSnackbar(`分享链接：${url}`, 'info');
    }
  };

  const exportItineraryImage = async () => {
    if (!itineraryRef.current) {
      showSnackbar('无法获取行程单内容', 'error');
      return;
    }

    try {
      showSnackbar('正在生成图片，请稍候...');
      
      const canvas = await html2canvas(itineraryRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        letterRendering: true
      });

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${itineraryTitle || '行程单'}.png`;
      link.href = dataUrl;
      link.click();

      showSnackbar('行程单已导出为图片');
    } catch (error) {
      console.error('导出图片失败:', error);
      showSnackbar('导出图片失败，请重试', 'error');
    }
  };

  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text) return;
    const next = [...chatMessages, { role: 'user', content: text }];
    setChatMessages(next);
    setChatInput('');
    setChatLoading(true);
    try {
      const { data } = await api.post('/api/ai/chat', { messages: next });
      setChatMessages([...next, { role: 'assistant', content: data.reply || '（空回复）' }]);
    } catch (e) {
      console.error(e);
      showSnackbar('对话请求失败', 'error');
      setChatMessages(next);
    } finally {
      setChatLoading(false);
    }
  };

  const saveEditSub = async () => {
    if (!editSub) return;
    try {
      await api.patch(`/api/subscriptions/${editSub.id}`, {
        email: editSub.email,
        departure_city: editSub.departure_city,
        budget: Number(editSub.budget),
        region: editSub.region,
        period: editSub.period,
        frequency: editSub.frequency,
      });
      setEditSub(null);
      await fetchSubscriptions();
      showSnackbar('订阅已更新');
    } catch (e) {
      console.error(e);
      showSnackbar('更新失败', 'error');
    }
  };

  const scrollToMain = () => {
    document.getElementById('main-tabs')?.scrollIntoView({ behavior: 'smooth' });
    setActiveTab(1);
  };

  const flightDialogFlight = flightDialog.flight;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ bgcolor: 'background.default', minHeight: '100vh' }}>
        <AppBar position="fixed" elevation={0} sx={{ bgcolor: 'rgba(5,10,24,0.88)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Toolbar sx={{ maxWidth: 1440, mx: 'auto', width: '100%' }}>
            <Avatar sx={{ mr: 2, bgcolor: 'secondary.main', boxShadow: '0 0 0 2px rgba(0,180,216,0.35)' }}>☁</Avatar>
            <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 800, letterSpacing: 0.5 }}>
              云端巡航
            </Typography>
            <Button color="inherit" onClick={() => showSnackbar('演示版：登录功能未接入', 'info')}>
              登录
            </Button>
            <Button variant="contained" color="secondary" sx={{ ml: 1 }} onClick={() => showSnackbar('演示版：注册功能未接入', 'info')}>
              注册
            </Button>
          </Toolbar>
        </AppBar>

        <Box sx={{ pt: 8 }}>
          <Box
            sx={{
              position: 'relative',
              overflow: 'hidden',
              color: 'common.white',
              py: { xs: 5, md: 8 },
              background:
                'radial-gradient(1000px 520px at 12% -8%, rgba(0,180,216,0.45), transparent 55%), radial-gradient(800px 420px at 92% 10%, rgba(124,58,237,0.28), transparent 50%), linear-gradient(128deg, #030712 0%, #0a1f44 38%, #014f86 100%)',
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                opacity: 0.09,
                backgroundImage:
                  'url("data:image/svg+xml,%3Csvg width=\'72\' height=\'72\' viewBox=\'0 0 72 72\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M0 36h72M36 0v72\' stroke=\'%23fff\' stroke-width=\'0.5\'/%3E%3C/svg%3E")',
              }}
            />
            <Box sx={{ position: 'absolute', top: '12%', right: '8%', width: 180, height: 180, borderRadius: '50%', background: 'rgba(0,180,216,0.12)', filter: 'blur(2px)' }} />
            <Box sx={{ position: 'absolute', bottom: '8%', left: '5%', width: 260, height: 260, borderRadius: '50%', background: 'rgba(99,102,241,0.1)', filter: 'blur(4px)' }} />
            <Container maxWidth="xl" sx={{ position: 'relative', zIndex: 1 }}>
              <Grid container spacing={4} alignItems="stretch">
                <Grid size={{ xs: 12, md: 7 }}>
                  <Chip label="Cloud Cruise · 智能旅航" size="small" sx={{ mb: 2, bgcolor: 'rgba(255,255,255,0.12)', color: 'common.white', border: '1px solid rgba(255,255,255,0.2)' }} />
                  <Typography
                    variant="h3"
                    sx={{
                      fontWeight: 800,
                      mb: 2,
                      fontSize: { xs: '1.85rem', md: '2.75rem' },
                      lineHeight: 1.15,
                      textShadow: '0 8px 40px rgba(0,0,0,0.35)',
                    }}
                  >
                    云端巡航
                    <Box component="span" sx={{ display: 'block', fontSize: '0.55em', fontWeight: 600, opacity: 0.92, mt: 1 }}>
                      地图捡漏 × 全包底价 × AI 行程与对话
                    </Box>
                  </Typography>
                  <Typography variant="subtitle1" sx={{ opacity: 0.9, mb: 3, maxWidth: 640, lineHeight: 1.7, fontWeight: 400 }}>

                  </Typography>
                  <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                    <Button variant="contained" color="secondary" size="large" sx={{ px: 3, fontWeight: 700 }} onClick={scrollToMain}>
                      进入全包底价流
                    </Button>
                    <Button
                      variant="outlined"
                      color="inherit"
                      size="large"
                      sx={{ borderColor: 'rgba(255,255,255,0.45)', fontWeight: 600 }}
                      onClick={() => setActiveTab(0)}
                    >
                      打开巡航地图
                    </Button>
                    <Button variant="text" color="inherit" size="large" sx={{ fontWeight: 600 }} onClick={() => setActiveTab(3)}>
                      配置订阅雷达
                    </Button>
                  </Stack>
                </Grid>
                <Grid size={{ xs: 12, md: 5 }}>
                  <Paper
                    sx={{
                      p: 3,
                      borderRadius: 3,
                      height: '100%',
                      background: 'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.06) 100%)',
                      border: '1px solid rgba(255,255,255,0.22)',
                      boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
                      backdropFilter: 'blur(14px)',
                    }}
                  >
                    <Typography sx={{ color: 'common.white', fontWeight: 700, mb: 0.5 }}>
                      热门出发地
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.75)', display: 'block', mb: 2 }}>
                      一键写入地图筛选 · 再点「刷新地图数据」
                    </Typography>
                    <Stack direction="row" flexWrap="wrap" gap={1}>
                      {['北京', '上海', '广州', '成都', '深圳'].map((c) => (
                        <Chip
                          key={c}
                          label={c}
                          onClick={() => {
                            setDepartureCity(c);
                            setActiveTab(0);
                          }}
                          sx={{
                            color: 'common.white',
                            borderColor: 'rgba(255,255,255,0.35)',
                            bgcolor: 'rgba(0,0,0,0.12)',
                            fontWeight: 600,
                            '&:hover': { bgcolor: 'rgba(0,180,216,0.25)' },
                          }}
                          variant="outlined"
                        />
                      ))}
                    </Stack>
                  </Paper>
                </Grid>
              </Grid>
            </Container>
          </Box>

          <Container maxWidth="xl" sx={{ py: 4 }} id="main-tabs">
            <Paper elevation={0} sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', mb: 3 }}>
              <Tabs
                value={activeTab}
                onChange={(_, v) => setActiveTab(v)}
                variant="scrollable"
                scrollButtons="auto"
                sx={{ px: 1, '& .MuiTab-root': { minHeight: 56, textTransform: 'none', fontWeight: 600 } }}
              >
                <Tab label="巡航地图" />
                <Tab label="全包底价流" />
                <Tab label="推送历史" />
                <Tab label="订阅雷达" />
                <Tab label="AI 工作台" />
                <Tab label="巡航对话" />
                <Tab label="动态行程单" />
              </Tabs>
            </Paper>

            {activeTab === 0 && (
              <Stack spacing={3}>
                <Paper sx={{ p: 3 }}>
                  <Typography variant="h6" gutterBottom fontWeight={700}>
                    巡航地图 · Visual Map
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    输入出发地与预算，地图展示各目的地当前样本库中的最低全包价；气泡颜色越绿性价比越高（按价格启发式分值）。
                  </Typography>
                  <Grid container spacing={2} alignItems="stretch">
                    <Grid size={{ xs: 12, md: 3 }}>
                      <TextField label="出发城市" value={departureCity} onChange={(e) => setDepartureCity(e.target.value)} fullWidth />
                    </Grid>
                    <Grid size={{ xs: 12, md: 3 }}>
                      <TextField
                        label="预算上限（含税全包）"
                        type="number"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        fullWidth
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 3 }}>
                      <LoadingButton loading={mapLoading} variant="contained" fullWidth sx={{ height: '100%', minHeight: 56 }} onClick={fetchMapData}>
                        刷新地图数据
                      </LoadingButton>
                    </Grid>
                    <Grid size={{ xs: 12, md: 3 }}>
                      <Button variant="outlined" fullWidth sx={{ height: '100%', minHeight: 56 }} onClick={() => setActiveTab(1)}>
                        去看底价瀑布流
                      </Button>
                    </Grid>
                  </Grid>
                  <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 2 }}>
                    <Chip label="预算 ¥500" onClick={() => setBudget(500)} />
                    <Chip label="预算 ¥1000" onClick={() => setBudget(1000)} />
                    <Chip label="预算 ¥2000" onClick={() => setBudget(2000)} />
                  </Stack>
                </Paper>
                <Suspense
                  fallback={
                    <Box
                      sx={{
                        height: 640,
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 2,
                      }}
                    >
                      <CircularProgress />
                    </Box>
                  }
                >
                  <ExplorationMap mapData={mapData} loading={mapLoading} onOpenFlight={openFlightById} />
                </Suspense>
                <Typography variant="caption" color="text.secondary">
                  地图使用 CARTO 底图（相对 OSM 国内可访问性更好）；若仍无法加载请检查网络或配置代理。
                </Typography>
              </Stack>
            )}

            {activeTab === 1 && (
              <Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }} flexWrap="wrap" gap={2}>
                  <Typography variant="h5" fontWeight={800}>
                    全包底价流 · True-Price
                  </Typography>
                  <Button variant="outlined" onClick={fetchFlights}>
                    重新加载
                  </Button>
                </Stack>
                {loading ? (
                  <LinearProgress />
                ) : (
                  <Grid container spacing={2}>
                    {flights.slice(0, 60).map((flight) => (
                      <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={flight.id}>
                        <Card
                          variant="outlined"
                          sx={{
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: 3,
                            overflow: 'hidden',
                            transition: 'transform 0.2s, box-shadow 0.2s',
                            '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 20px 50px rgba(10,31,68,0.12)' },
                          }}
                        >
                          <Box
                            sx={{
                              px: 2,
                              pt: 2,
                              pb: 1,
                              background: 'linear-gradient(110deg, rgba(0,180,216,0.2) 0%, rgba(10,31,68,0.06) 55%, rgba(147,51,234,0.12) 100%)',
                            }}
                          >
                            <Typography fontWeight={800}>
                              {flight.departure_city} → {flight.arrival_city}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {flight.airline}
                            </Typography>
                          </Box>
                          <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            <Box>
                              <Typography variant="h5" color="primary" fontWeight={800}>
                                全包价 ¥{flight.total_price}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                裸票 ¥{flight.base_price ?? '—'} + 机建燃油 ¥{flight.tax_fuel ?? '—'} + 行李额 ¥{flight.baggage_fee ?? 0}{' '}
                                （示意拆分）
                              </Typography>
                            </Box>
                            <Stack direction="row" flexWrap="wrap" gap={0.5}>
                              {(flight.tags || []).map((tag) => (
                                <Chip key={tag} size="small" label={`[${tag}]`} />
                              ))}
                            </Stack>
                            <Typography variant="body2" color="text.secondary">
                              {String(flight.departure_time).slice(0, 16)} 起飞 → {String(flight.arrival_time).slice(11, 16)} 到港
                            </Typography>
                            <Paper
                              elevation={0}
                              sx={{
                                p: 1.5,
                                borderRadius: 2,
                                background: 'linear-gradient(145deg, rgba(255,152,0,0.14) 0%, rgba(233,30,99,0.06) 50%, rgba(0,180,216,0.08) 100%)',
                                border: '1px solid rgba(255,152,0,0.35)',
                                position: 'relative',
                                overflow: 'hidden',
                              }}
                            >
                              <Box
                                sx={{
                                  position: 'absolute',
                                  top: -20,
                                  right: -16,
                                  width: 80,
                                  height: 80,
                                  borderRadius: '50%',
                                  background: 'rgba(255,87,34,0.12)',
                                  pointerEvents: 'none',
                                }}
                              />
                              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ mb: 1, position: 'relative' }}>
                                <Stack direction="row" alignItems="center" spacing={1}>
                                  <Typography component="span" sx={{ fontSize: '1.2rem' }}>
                                    ⏱
                                  </Typography>
                                  <Typography variant="subtitle2" fontWeight={800} color="warning.dark">
                                    犹豫成本 · 稀缺度
                                  </Typography>
                                </Stack>
                                <Chip size="small" label="示意数据" variant="outlined" sx={{ height: 22 }} />
                              </Stack>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25, lineHeight: 1.6 }}>

                                <strong>{flight.view_count}</strong> 次浏览——犹豫越久，错过低价概率越高。
                              </Typography>
                              <Typography variant="caption" fontWeight={700} color="success.dark" sx={{ display: 'block', mb: 0.5 }}>
                                好价「企稳」余量（时间越长越宽）
                              </Typography>
                              <LinearProgress
                                variant="determinate"
                                value={Math.min(100, Math.max(6, ((Number(flight.expire_hours) || 0) / 24) * 100))}
                                sx={{
                                  height: 10,
                                  borderRadius: 5,
                                  mb: 1.25,
                                  bgcolor: 'rgba(0,0,0,0.07)',
                                  '& .MuiLinearProgress-bar': {
                                    borderRadius: 5,
                                    background: 'linear-gradient(90deg, #2e7d32, #66bb6a)',
                                  },
                                }}
                              />
                              <Typography variant="caption" fontWeight={700} color="secondary.dark" sx={{ display: 'block', mb: 0.5 }}>
                                围观热度（越高越抢手）
                              </Typography>
                              <LinearProgress
                                variant="determinate"
                                value={Math.min(100, Math.max(8, Number(flight.view_count) / 25))}
                                sx={{
                                  height: 8,
                                  borderRadius: 4,
                                  bgcolor: 'rgba(0,0,0,0.07)',
                                  '& .MuiLinearProgress-bar': {
                                    borderRadius: 4,
                                    background: 'linear-gradient(90deg, #00838f, #4dd0e1)',
                                  },
                                }}
                              />
                            </Paper>
                            <Divider />
                            <Typography variant="subtitle2" fontWeight={700}>
                              目的地 7 日天气趋势
                            </Typography>
                            <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5 }}>
                              {(flight.weather?.forecast || []).slice(0, 7).map((day) => (
                                <Paper key={day.date} variant="outlined" sx={{ px: 1.2, py: 1, minWidth: 88, textAlign: 'center' }}>
                                  <Typography variant="caption" display="block">
                                    {day.date?.slice(5)}
                                  </Typography>
                                  <Typography variant="body2" fontWeight={700}>
                                    {day.temp}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {day.condition}
                                  </Typography>
                                </Paper>
                              ))}
                            </Stack>
                            <Stack direction="row" spacing={1} sx={{ mt: 'auto', pt: 1 }} flexWrap="wrap" useFlexGap>
                              <Button variant="contained" onClick={() => openFlightById(flight.id)}>
                                立即去抢
                              </Button>
                              <Button
                                variant="outlined"
                                onClick={() => {
                                  handleAiChange('leaveNote', 'flightId', String(flight.id));
                                  handleAiChange('tripPlan', 'flightId', String(flight.id));
                                  setActiveTab(4);
                                  showSnackbar('已带入航班 ID 至 AI 工具', 'info');
                                }}
                              >
                                AI 工具
                              </Button>
                              <Button
                                size="small"
                                onClick={() => {
                                  setActiveTab(2);
                                  showSnackbar('在推送历史中对比同航线历史价', 'info');
                                }}
                              >
                                推送历史
                              </Button>
                            </Stack>
                          </CardContent>
                        </Card>
                      </Grid>
                    ))}
                  </Grid>
                )}
              </Box>
            )}

            {activeTab === 2 && (
              <Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }} flexWrap="wrap" gap={2}>
                  <Typography variant="h5" fontWeight={800}>
                    推送历史
                  </Typography>
                  <Button variant="contained" onClick={revalidateAlerts}>
                    一键校验价格是否仍有效
                  </Button>
                </Stack>
                <Paper variant="outlined" sx={{ p: 2 }}>
                  {alertLoading ? (
                    <LinearProgress />
                  ) : (
                    <Stack spacing={2}>
                      {alertHistory.map((alert) => (
                        <Paper
                          key={alert.id}
                          variant="outlined"
                          sx={{
                            p: 2,
                            borderColor: alert.is_valid ? 'success.light' : 'warning.light',
                            bgcolor: alert.is_valid ? 'rgba(46,125,50,0.04)' : 'rgba(237,108,2,0.06)',
                          }}
                        >
                          <Grid container spacing={2} alignItems="center">
                            <Grid size={{ xs: 12, md: 6 }}>
                              <Typography fontWeight={800}>
                                {alert.departure_city} → {alert.arrival_city}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                推送时间（分钟级）：{new Date(alert.push_time).toLocaleString()}
                              </Typography>
                            </Grid>
                            <Grid size={{ xs: 12, md: 3 }}>
                              <Typography variant="h6" color={alert.is_valid ? 'success.main' : 'warning.main'} fontWeight={800}>
                                ¥{alert.price}
                              </Typography>
                              <Chip size="small" label={alert.is_valid ? '仍有效（示意）' : '可能已调价'} />
                            </Grid>
                            <Grid size={{ xs: 12, md: 3 }} sx={{ textAlign: { md: 'right' } }}>
                              <Typography variant="body2">性价比分值 {alert.value_score}/100</Typography>
                              <Rating
                                value={Math.min(5, Math.max(0, (Number(alert.value_score) || 0) / 20))}
                                readOnly
                                size="small"
                              />
                              <Button sx={{ mt: 1 }} size="small" variant="contained" onClick={() => openFlightById(alert.flight_id)}>
                                打开对应航班卡片
                              </Button>
                            </Grid>
                          </Grid>
                        </Paper>
                      ))}
                    </Stack>
                  )}
                </Paper>
              </Box>
            )}

            {activeTab === 3 && (
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Paper
                    sx={{
                      p: 3,
                      height: '100%',
                      background: 'linear-gradient(180deg, rgba(0,180,216,0.08) 0%, rgba(10,31,68,0.04) 100%)',
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="h6" fontWeight={800} gutterBottom>
                      在哪里能订阅？
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.7 }}>
                      在本页右侧表单新建一条「邮件雷达」即可。你也可以从底价卡片的链路进入此处；保存后会在下方「我的订阅」列表中出现，支持随时修改或删除。
                    </Typography>
                    <Divider sx={{ my: 2 }} />
                    <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                      快速入口
                    </Typography>
                    <Stack spacing={1}>
                      <Button size="small" variant="outlined" onClick={() => setActiveTab(0)}>
                        去巡航地图
                      </Button>
                      <Button size="small" variant="outlined" onClick={() => setActiveTab(1)}>
                        去全包底价流
                      </Button>
                      <Button size="small" variant="outlined" onClick={() => setActiveTab(5)}>
                        打开巡航对话问怎么订
                      </Button>
                    </Stack>
                  </Paper>
                </Grid>
                <Grid size={{ xs: 12, md: 8 }}>
                  <Paper sx={{ p: 3, mb: 3 }}>
                    <Typography variant="h5" gutterBottom fontWeight={800}>
                      订阅雷达 · QQ / 邮箱
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      出发地、预算、目标地区、时段与推送频率；保存后写入服务器内存列表（演示环境）。
                    </Typography>
                    <form onSubmit={handleSubscribeSubmit}>
                      <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <TextField name="email" label="邮箱" value={subscribeForm.email} onChange={handleSubscribeChange} fullWidth required />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <TextField name="departureCity" label="出发城市" value={subscribeForm.departureCity} onChange={handleSubscribeChange} fullWidth required />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <TextField name="budget" label="预算上限" type="number" value={subscribeForm.budget} onChange={handleSubscribeChange} fullWidth required />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <TextField name="region" label="目标地区" value={subscribeForm.region} onChange={handleSubscribeChange} fullWidth required />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <TextField name="period" label="时间段" value={subscribeForm.period} onChange={handleSubscribeChange} fullWidth required />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <FormControl fullWidth>
                            <InputLabel>推送频率</InputLabel>
                            <Select
                              label="推送频率"
                              value={subscribeForm.frequency}
                              onChange={(e) => setSubscribeForm((p) => ({ ...p, frequency: e.target.value }))}
                            >
                              <MenuItem value="发现即推送">发现即推送</MenuItem>
                              <MenuItem value="每日早报总结">每日早报总结</MenuItem>
                            </Select>
                          </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <LoadingButton type="submit" loading={subscribeLoading} variant="contained" color="secondary" fullWidth size="large">
                            新建订阅
                          </LoadingButton>
                        </Grid>
                      </Grid>
                    </form>
                  </Paper>
                  <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
                    我的订阅
                  </Typography>
                  <Stack spacing={2}>
                    {subscriptions.length === 0 ? (
                      <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
                        暂无订阅，填写上方表单即可创建第一条。
                      </Paper>
                    ) : (
                      subscriptions.map((s) => (
                        <Paper
                          key={s.id}
                          variant="outlined"
                          sx={{
                            p: 2,
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 2,
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderColor: 'rgba(0,180,216,0.25)',
                          }}
                        >
                          <Box>
                            <Typography fontWeight={800}>
                              {s.departure_city} → 预算 ¥{s.budget} · {s.region}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {s.email} · {s.period} · {s.frequency}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1}>
                            <Button size="small" variant="contained" onClick={() => setEditSub({ ...s })}>
                              修改
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              variant="outlined"
                              onClick={async () => {
                                if (!window.confirm('确定删除该订阅？')) return;
                                try {
                                  await api.delete(`/api/subscriptions/${s.id}`);
                                  await fetchSubscriptions();
                                  showSnackbar('已删除');
                                } catch (e) {
                                  console.error(e);
                                  showSnackbar('删除失败', 'error');
                                }
                              }}
                            >
                              删除
                            </Button>
                          </Stack>
                        </Paper>
                      ))
                    )}
                  </Stack>
                </Grid>
              </Grid>
            )}

            {activeTab === 4 && (
              <Grid container spacing={3}>
                <Grid size={{ xs: 12 }}>
                  <Stack spacing={0.5} sx={{ mb: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Chip
                        size="small"
                        label={
                          llmConfigured == null
                            ? '正在检测模型配置…'
                            : llmConfigured
                              ? `大模型已配置${chatEngine ? `（${chatEngine}）` : ''}`
                              : '未配置密钥：当前为离线模板'
                        }
                        color={llmConfigured ? 'success' : llmConfigured === false ? 'warning' : 'default'}
                        variant={llmConfigured ? 'filled' : 'outlined'}
                      />
                      <Button size="small" variant="text" onClick={fetchAiStatus}>
                        刷新检测
                      </Button>
                    </Stack>
                    {llmEndpoint ? (
                      <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>

                      </Typography>
                    ) : null}
                  </Stack>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Paper sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Typography variant="h6" fontWeight={700}>
                      AI 请假条生成器
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      选老板性格 + 航班，走 LangChain 调模型生成「离谱但还能念」的请假段子；没配密钥时用内置搞笑模板抽签。
                    </Typography>
                    <FormControl fullWidth>
                      <InputLabel>老板性格</InputLabel>
                      <Select
                        label="老板性格"
                        value={aiForm.leaveNote.bossType}
                        onChange={(e) => handleAiChange('leaveNote', 'bossType', e.target.value)}
                      >
                        {BOSS_TYPES.map((b) => (
                          <MenuItem key={b} value={b}>
                            {b}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl fullWidth>
                      <InputLabel>关联航班</InputLabel>
                      <Select
                        label="关联航班"
                        value={aiForm.leaveNote.flightId}
                        onChange={(e) => handleAiChange('leaveNote', 'flightId', e.target.value)}
                      >
                        <MenuItem value="">请选择</MenuItem>
                        {flights.slice(0, 80).map((f) => (
                          <MenuItem key={f.id} value={String(f.id)}>
                            #{f.id} {f.departure_city}→{f.arrival_city} ¥{f.total_price}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <LoadingButton variant="contained" onClick={handleGenerateLeaveNote} loading={aiLoading.leaveNote}>
                      一键生成请假理由
                    </LoadingButton>
                    <Paper variant="outlined" sx={{ p: 2, flex: 1, bgcolor: 'grey.50' }}>
                      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{aiForm.leaveNote.result || '生成结果将显示在这里。'}</Typography>
                    </Paper>
                  </Paper>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Paper sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Typography variant="h6" fontWeight={700}>
                      AI 智能行程规划
                    </Typography>
                    <FormControl fullWidth>
                      <InputLabel>锁定航班</InputLabel>
                      <Select
                        label="锁定航班"
                        value={aiForm.tripPlan.flightId}
                        onChange={(e) => handleAiChange('tripPlan', 'flightId', e.target.value)}
                      >
                        <MenuItem value="">请选择</MenuItem>
                        {flights.slice(0, 80).map((f) => (
                          <MenuItem key={f.id} value={String(f.id)}>
                            #{f.id} {f.departure_city}→{f.arrival_city}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl fullWidth>
                      <InputLabel>旅行风格</InputLabel>
                      <Select
                        label="旅行风格"
                        value={aiForm.tripPlan.travelStyle}
                        onChange={(e) => handleAiChange('tripPlan', 'travelStyle', e.target.value)}
                      >
                        {TRAVEL_STYLES.map((s) => (
                          <MenuItem key={s} value={s}>
                            {s}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <LoadingButton variant="contained" color="secondary" onClick={handleGenerateTripPlan} loading={aiLoading.tripPlan}>
                      生成行程攻略
                    </LoadingButton>
                    <Paper variant="outlined" sx={{ p: 2, flex: 1, bgcolor: 'grey.50', overflow: 'auto' }}>
                      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{aiForm.tripPlan.result || '行程规划将显示在这里。'}</Typography>
                    </Paper>
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" onClick={syncAiToItinerary}>
                        写入动态行程单
                      </Button>
                      <Button onClick={() => setActiveTab(6)}>打开行程单</Button>
                    </Stack>
                  </Paper>
                </Grid>
              </Grid>
            )}

            {activeTab === 5 && (
              <Paper sx={{ p: 3, minHeight: 520, display: 'flex', flexDirection: 'column' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2} sx={{ mb: 2 }}>
                  <Box>
                    <Typography variant="h5" fontWeight={800}>
                      巡航对话
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      后端使用 <strong>LangChain + ChatOpenAI</strong> 调 SiliconFlow 兼容接口；可问比价、订阅、行程。上下文仅保留在本页。
                    </Typography>
                    {llmEndpoint ? (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, wordBreak: 'break-all' }}>
                        模型 BASE：{llmEndpoint}
                        {chatEngine ? ` · ${chatEngine}` : ''}
                      </Typography>
                    ) : null}
                  </Box>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => {
                      setChatMessages([]);
                      showSnackbar('已清空对话');
                    }}
                  >
                    清空会话
                  </Button>
                </Stack>
                <Paper
                  variant="outlined"
                  sx={{
                    flex: 1,
                    p: 2,
                    mb: 2,
                    overflow: 'auto',
                    maxHeight: 420,
                    bgcolor: 'rgba(10,31,68,0.02)',
                  }}
                >
                  {chatMessages.length === 0 ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                      你好，我是云端巡航助手。试试问：「预算 800 从北京出发去哪划算？」
                    </Typography>
                  ) : (
                    <Stack spacing={1.5}>
                      {chatMessages.map((m, i) => (
                        <Box
                          key={i}
                          sx={{
                            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                            maxWidth: '88%',
                            px: 2,
                            py: 1.25,
                            borderRadius: 2,
                            bgcolor: m.role === 'user' ? 'primary.main' : 'grey.100',
                            color: m.role === 'user' ? '#fff' : 'text.primary',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          <Typography variant="caption" sx={{ opacity: 0.85, display: 'block', mb: 0.5 }}>
                            {m.role === 'user' ? '你' : '巡航助手'}
                          </Typography>
                          {m.content}
                        </Box>
                      ))}
                      {chatLoading ? <LinearProgress sx={{ mt: 1 }} /> : null}
                    </Stack>
                  )}
                </Paper>
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  <TextField
                    fullWidth
                    multiline
                    minRows={1}
                    maxRows={4}
                    placeholder="输入消息，Enter 发送（Shift+Enter 换行）"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendChat();
                      }
                    }}
                  />
                  <LoadingButton variant="contained" color="secondary" loading={chatLoading} onClick={sendChat} sx={{ minWidth: 100, height: 56 }}>
                    发送
                  </LoadingButton>
                </Stack>
              </Paper>
            )}

            {activeTab === 6 && (
              <Stack spacing={2}>
                <Paper variant="outlined" sx={{ borderRadius: 2 }}>
                  <Tabs value={itinerarySubTab} onChange={(_, v) => setItinerarySubTab(v)} sx={{ px: 2 }}>
                    <Tab label="时间轴视图" />
                    <Tab label="路线地图视图" />
                  </Tabs>
                </Paper>

                {itinerarySubTab === 0 && (
                  <Paper sx={{ p: 3 }} ref={itineraryRef}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2} sx={{ mb: 2 }}>
                      <TextField label="行程标题" value={itineraryTitle} onChange={(e) => setItineraryTitle(e.target.value)} sx={{ minWidth: 280 }} />
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        <Button variant="outlined" onClick={exportItineraryJson}>
                          导出行程 JSON
                        </Button>
                        <Button variant="contained" onClick={sharePoster}>
                          复制分享文案 / 链接
                        </Button>
                        <Button variant="outlined" onClick={exportItineraryImage}>
                          导出为图片
                        </Button>
                        <Button variant="outlined" onClick={addItineraryDay}>
                          增加一天
                        </Button>
                        <Button variant="contained" color="secondary" onClick={() => setAddOpen(true)}>
                          添加节点
                        </Button>
                      </Stack>
                    </Stack>
                    {itineraryDays.map((day, dIdx) => (
                      <Box key={day.id} sx={{ mb: 4 }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-start' }} sx={{ mb: 2 }}>
                          <TextField
                            fullWidth
                            label={`第 ${dIdx + 1} 天 · 主题文案`}
                            value={day.title}
                            onChange={(e) => setDayTitle(dIdx, e.target.value)}
                            multiline
                            minRows={1}
                            placeholder="例如：第1天：抵达机场，入住酒店，市区主要景点打卡"
                          />
                          <Button color="error" variant="outlined" sx={{ flexShrink: 0, mt: { sm: 0.5 } }} onClick={() => removeItineraryDay(dIdx)}>
                            删除本天
                          </Button>
                        </Stack>
                        <Stack spacing={2} sx={{ pl: { sm: 2 }, borderLeft: { sm: '3px solid' }, borderColor: 'divider' }}>
                          {day.items.map((it) => (
                            <Paper key={it.id} variant="outlined" sx={{ p: 2, ml: { sm: 2 } }}>
                              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
                                <Box>
                                  <Typography fontWeight={700}>
                                    {it.time} · {it.title}
                                  </Typography>
                                  <Typography variant="body2" color="text.secondary">
                                    {it.desc}
                                  </Typography>
                                  <Chip size="small" label={it.type} sx={{ mt: 1 }} />
                                </Box>
                                <Stack spacing={0.5} alignItems="flex-end">
                                  {it.otaLink ? (
                                    <Link href={it.otaLink} target="_blank" rel="noreferrer">
                                      酒店分佣预订
                                    </Link>
                                  ) : null}
                                  {it.ticketLink ? (
                                    <Link href={it.ticketLink} target="_blank" rel="noreferrer">
                                      门票 / 一日游
                                    </Link>
                                  ) : null}
                                  <Button size="small" color="error" variant="text" onClick={() => removeItineraryItem(dIdx, it.id)}>
                                    删除
                                  </Button>
                                </Stack>
                              </Stack>
                            </Paper>
                          ))}
                        </Stack>
                      </Box>
                    ))}
                    <Typography variant="caption" color="text.secondary">
                      商业化位：酒店 OTA、门票按钮为示意链接；长图海报可用浏览器打印为 PDF 代替。
                    </Typography>
                  </Paper>
                )}

                {itinerarySubTab === 1 && (
                  <Paper sx={{ p: 2 }}>
                    <Typography sx={{ mb: 2 }} fontWeight={700}>
                      按天显示动线（含大致通勤折线，示意）
                    </Typography>
                    {itineraryDays.map((day) => {
                      const geoItems = (day.items || []).filter((i) => i.lat != null && i.lng != null);
                      return (
                        <Box key={day.id} sx={{ mb: 3 }}>
                          <Typography fontWeight={700} sx={{ mb: 1 }}>
                            {day.title}
                          </Typography>
                          {geoItems.length ? (
                            <Box sx={{ height: 360, borderRadius: 2, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
                              <Suspense
                                fallback={
                                  <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <CircularProgress />
                                  </Box>
                                }
                              >
                                <ExplorationMap
                                  variant="route"
                                  height={360}
                                  mapData={geoItems.map((it) => ({
                                    city: it.title,
                                    lat: it.lat,
                                    lng: it.lng,
                                    price: 0,
                                    flight_id: null,
                                    value_score: 80,
                                  }))}
                                  loading={false}
                                  onOpenFlight={() => {}}
                                />
                              </Suspense>
                            </Box>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              当天节点无坐标，可在「添加行程」后于数据中补充经纬度，或接入地理编码服务。
                            </Typography>
                          )}
                        </Box>
                      );
                    })}
                  </Paper>
                )}
              </Stack>
            )}
          </Container>

          <Box sx={{ py: 4, mt: 4, bgcolor: '#050a18', color: 'common.white', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <Container maxWidth="xl">
              <Typography variant="body2" sx={{ opacity: 0.85 }}>
                © 2026 云端巡航 · 演示数据与示意链接
              </Typography>
            </Container>
          </Box>
        </Box>

        <Dialog open={flightDialog.open} onClose={() => setFlightDialog({ open: false, flight: null })} maxWidth="sm" fullWidth>
          <DialogTitle>精简航班卡片</DialogTitle>
          <DialogContent dividers>
            {flightDialogFlight ? (
              <Stack spacing={1.5}>
                <Typography variant="h6" fontWeight={800}>
                  {flightDialogFlight.departure_city} → {flightDialogFlight.arrival_city}
                </Typography>
                <Typography>全包价 ¥{flightDialogFlight.total_price}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {flightDialogFlight.airline} · {String(flightDialogFlight.departure_time).slice(0, 16)} —{' '}
                  {String(flightDialogFlight.arrival_time).slice(0, 16)}
                </Typography>
                <Stack direction="row" flexWrap="wrap" gap={0.5}>
                  {(flightDialogFlight.tags || []).map((t) => (
                    <Chip key={t} size="small" label={t} />
                  ))}
                </Stack>
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    border: '1px solid rgba(255,152,0,0.35)',
                    background: 'linear-gradient(145deg, rgba(255,152,0,0.12), rgba(0,180,216,0.06))',
                  }}
                >
                  <Typography variant="caption" fontWeight={800} color="warning.dark" display="block" gutterBottom>
                    犹豫成本 · 稀缺度
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1, lineHeight: 1.55 }}>
                    约 <strong>{flightDialogFlight.expire_hours}</strong> 小时内价格变动风险升高；近 1 小时约{' '}
                    <strong>{flightDialogFlight.view_count}</strong> 次浏览（示意）
                  </Typography>
                  <Typography variant="caption" color="success.dark" fontWeight={600} display="block" sx={{ mb: 0.5 }}>
                    好价企稳余量
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, Math.max(6, ((Number(flightDialogFlight.expire_hours) || 0) / 24) * 100))}
                    sx={{
                      height: 8,
                      borderRadius: 4,
                      mb: 1,
                      bgcolor: 'rgba(0,0,0,0.07)',
                      '& .MuiLinearProgress-bar': { borderRadius: 4, background: 'linear-gradient(90deg, #2e7d32, #66bb6a)' },
                    }}
                  />
                  <Typography variant="caption" color="secondary.dark" fontWeight={600} display="block" sx={{ mb: 0.5 }}>
                    围观热度
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, Math.max(8, Number(flightDialogFlight.view_count) / 25))}
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      bgcolor: 'rgba(0,0,0,0.07)',
                      '& .MuiLinearProgress-bar': { borderRadius: 3, background: 'linear-gradient(90deg, #00838f, #4dd0e1)' },
                    }}
                  />
                </Paper>
              </Stack>
            ) : null}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFlightDialog({ open: false, flight: null })}>关闭</Button>
            <Button
              onClick={() => {
                handleAiChange('leaveNote', 'flightId', String(flightDialogFlight.id));
                handleAiChange('tripPlan', 'flightId', String(flightDialogFlight.id));
                setFlightDialog({ open: false, flight: null });
                setActiveTab(4);
              }}
            >
              去 AI 工具
            </Button>
            <Button
              variant="contained"
              onClick={() => {
                const dest = flightDialogFlight.arrival_city;
                setItineraryTitle(`${dest} 行程草稿`);
                setItineraryDays([
                  {
                    id: uid(),
                    day: 1,
                    title: `第 1 天 · ${dest}`,
                    items: [
                      {
                        id: uid(),
                        time: '抵达后',
                        title: '抵达 & 入住',
                        desc: `基于航班 #${flightDialogFlight.id} 自动占位，可继续「添加行程」细化`,
                        type: '交通',
                      },
                    ],
                  },
                ]);
                setFlightDialog({ open: false, flight: null });
                setActiveTab(6);
                showSnackbar('已根据航班生成行程单草稿', 'success');
              }}
            >
              加入行程单
            </Button>
            <Button variant="outlined" href="https://www.fliggy.com" target="_blank" rel="noreferrer">
              外部预订（示意）
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle>添加行程节点</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <FormControl fullWidth>
                <InputLabel>插入到哪一天</InputLabel>
                <Select
                  label="插入到哪一天"
                  value={addForm.dayIndex}
                  onChange={(e) => setAddForm((f) => ({ ...f, dayIndex: Number(e.target.value) }))}
                >
                  {itineraryDays.map((d, i) => (
                    <MenuItem key={d.id} value={i}>
                      {d.title}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="时间" value={addForm.time} onChange={(e) => setAddForm((f) => ({ ...f, time: e.target.value }))} />
              <TextField label="标题" value={addForm.title} onChange={(e) => setAddForm((f) => ({ ...f, title: e.target.value }))} required />
              <TextField label="说明" value={addForm.desc} onChange={(e) => setAddForm((f) => ({ ...f, desc: e.target.value }))} multiline minRows={2} />
              <FormControl fullWidth>
                <InputLabel>类型</InputLabel>
                <Select label="类型" value={addForm.type} onChange={(e) => setAddForm((f) => ({ ...f, type: e.target.value }))}>
                  {['交通', '住宿', '景点', '美食', '购物', '其他'].map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddOpen(false)}>取消</Button>
            <Button variant="contained" onClick={addItineraryItem}>
              保存
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog open={Boolean(editSub)} onClose={() => setEditSub(null)} maxWidth="sm" fullWidth>
          <DialogTitle>{editSub ? `修改订阅 #${editSub.id}` : '修改订阅'}</DialogTitle>
          <DialogContent>
            {editSub ? (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <TextField label="邮箱" value={editSub.email} onChange={(e) => setEditSub({ ...editSub, email: e.target.value })} fullWidth />
                <TextField
                  label="出发城市"
                  value={editSub.departure_city}
                  onChange={(e) => setEditSub({ ...editSub, departure_city: e.target.value })}
                  fullWidth
                />
                <TextField
                  label="预算上限"
                  type="number"
                  value={editSub.budget}
                  onChange={(e) => setEditSub({ ...editSub, budget: e.target.value })}
                  fullWidth
                />
                <TextField label="目标地区" value={editSub.region} onChange={(e) => setEditSub({ ...editSub, region: e.target.value })} fullWidth />
                <TextField label="时间段" value={editSub.period} onChange={(e) => setEditSub({ ...editSub, period: e.target.value })} fullWidth />
                <FormControl fullWidth>
                  <InputLabel>推送频率</InputLabel>
                  <Select
                    label="推送频率"
                    value={editSub.frequency}
                    onChange={(e) => setEditSub({ ...editSub, frequency: e.target.value })}
                  >
                    <MenuItem value="发现即推送">发现即推送</MenuItem>
                    <MenuItem value="每日早报总结">每日早报总结</MenuItem>
                  </Select>
                </FormControl>
              </Stack>
            ) : null}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditSub(null)}>取消</Button>
            <Button variant="contained" onClick={saveEditSub}>
              保存修改
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
          <Alert severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))} sx={{ width: '100%' }}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}

export default App;
