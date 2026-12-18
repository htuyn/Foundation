import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Camera, Check, Clock3, CloudOff, Download, FileBarChart, Minus, Plus, RefreshCw, RotateCcw, ScanLine, Search, Settings, ShieldCheck, Trash2, Wifi } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { PageHeader, StatusBadge } from '../components/common'
import { BarcodeScannerDialog } from '../components/BarcodeScannerDialog'
import { useWarehouse, warehouseApiEnabled } from '../data/WarehouseContext'
import { useScannerBasket } from '../features/scanner/ScannerBasketContext'
import { RemoteScannerButton } from '../features/scanner/RemoteScannerButton'
import { scannerMode } from '../features/scanner/scannerService'
import type { ScanEvent, ScanResult } from '../features/scanner/types'
import { listGateTransactions, persistGateTransaction, updateGateTransaction } from '../features/scanner/gateQueueStore'
import type { GateTransaction } from '../features/scanner/gateTransactionCore'
import { useAuth } from '../features/auth/AuthContext'
import { authenticatedRequest } from '../features/auth/authClient'
import { notify } from '../lib/feedback'
import type { Product } from '../types'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export function ReportsPage() {
  const { data } = useWarehouse()
  const [period, setPeriod] = useState(30)
  const start = Date.now() - period * 86400000
  const transactions = data.transactions.filter((item) => new Date(item.createdAt).getTime() >= start)
  const stockValue = data.inventory.reduce((sum, item) => sum + item.quantity * (data.products.find((product) => product.id === item.productId)?.cost ?? 0), 0)
  const chartData = data.products.map((product) => ({ name: product.name.length > 17 ? `${product.name.slice(0, 17)}…` : product.name, quantity: transactions.filter((item) => item.productId === product.id && item.type === 'Xuất kho').reduce((sum, item) => sum + item.quantity, 0) })).filter((item) => item.quantity > 0).sort((a, b) => b.quantity - a.quantity).slice(0, 6)
  const summary = [{ label: 'Giá trị tồn kho', value: money.format(stockValue) }, { label: 'Lượt nhập hàng', value: transactions.filter((item) => item.type === 'Nhập kho').length.toLocaleString('vi-VN') }, { label: 'Lượt xuất hàng', value: transactions.filter((item) => item.type === 'Xuất kho').length.toLocaleString('vi-VN') }, { label: 'Giao dịch điều chỉnh', value: transactions.filter((item) => item.type === 'Điều chỉnh').length.toLocaleString('vi-VN') }]
  const exportCsv = () => { const rows = [['Sản phẩm', 'SKU', 'Số lượng xuất', 'Giá trị tồn'], ...data.products.map((product) => [product.name, product.sku, String(transactions.filter((item) => item.productId === product.id && item.type === 'Xuất kho').reduce((sum, item) => sum + item.quantity, 0)), String(data.inventory.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0) * product.cost)])]; const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'bao-cao-kho.csv'; link.click(); URL.revokeObjectURL(url) }
  return <div className="page-content"><PageHeader eyebrow="PHÂN TÍCH HIỆU SUẤT" title="Báo cáo & phân tích" description="Tổng hợp hoạt động kho dựa trên dữ liệu giao dịch thực tế của ứng dụng." action={<button className="button button-secondary" onClick={exportCsv}><Download size={16} />Xuất báo cáo CSV</button>} /><div className="list-toolbar report-toolbar"><span className="results-count">Khoảng thời gian báo cáo</span><select value={period} onChange={(event) => setPeriod(Number(event.target.value))}><option value={7}>7 ngày gần đây</option><option value={30}>30 ngày gần đây</option><option value={90}>90 ngày gần đây</option></select></div><div className="report-summary">{summary.map((item) => <div className="panel report-kpi" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div><div className="panel report-chart-panel"><div className="panel-heading"><div><h2>Sản phẩm xuất kho nhiều nhất</h2><p>Số lượng xuất trong {period} ngày gần đây</p></div></div>{chartData.length ? <div className="report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 22, top: 8, bottom: 8 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--chart-grid)" /><XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} /><YAxis dataKey="name" type="category" width={160} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} /><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} /><Bar dataKey="quantity" name="Số lượng xuất" fill="#4779e6" radius={[0, 5, 5, 0]} barSize={22} /></BarChart></ResponsiveContainer></div> : <div className="empty-state">Chưa có giao dịch xuất trong khoảng thời gian này.</div>}</div><div className="panel list-panel"><div className="panel-heading padded"><div><h2>Cảnh báo hàng tồn thấp</h2><p>Các sản phẩm cần bổ sung theo định mức</p></div><Link to="/inventory" className="text-link">Xem tồn kho <ArrowRight size={14} /></Link></div><div className="table-scroll"><table className="data-table"><thead><tr><th>SẢN PHẨM</th><th>SKU</th><th>SỐ LƯỢNG TỒN</th><th>ĐỊNH MỨC</th><th>GIÁ TRỊ TỒN</th><th>TRẠNG THÁI</th></tr></thead><tbody>{data.products.map((product) => ({ product, quantity: data.inventory.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0) })).filter(({ product, quantity }) => quantity <= product.minStock).map(({ product, quantity }) => <tr key={product.id}><td className="table-primary">{product.name}</td><td>{product.sku}</td><td>{quantity} {product.unit}</td><td>{product.minStock}</td><td>{money.format(quantity * product.cost)}</td><td><StatusBadge tone="danger">Sắp hết</StatusBadge></td></tr>)}</tbody></table></div></div></div>
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError && /fetch|network|load/i.test((error as TypeError).message)) return true
  const status = (error as { status?: number })?.status
  return typeof status === 'number' && status >= 500
}

export function BarcodePage() {
  const { data, lookupProduct } = useWarehouse()
  const { user } = useAuth()
  const { items: basket, addProduct, updateQuantity, removeProduct, clear } = useScannerBasket()
  const [value, setValue] = useState('')
  const [term, setTerm] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [scanResults, setScanResults] = useState<ScanResult[]>([])
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [offlineQueue, setOfflineQueue] = useState<GateTransaction[]>([])
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'synced'>('all')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncAuthWarning, setSyncAuthWarning] = useState(false)
  const processedEventsRef = useRef(new Set<string>())
  const addedToBasketRef = useRef(new Set<string>())
  const scanQueueRef = useRef(Promise.resolve())
  const lookupRequestRef = useRef(0)
  const syncLockRef = useRef(false)
  const syncFnRef = useRef<() => Promise<void>>(async () => { })
  // Khi online event fire, mount lần đầu hoặc bấm Đồng bộ ngay: bypass retryAt check
  const forceSyncRef = useRef(false)
  const [resolvedLookup, setResolvedLookup] = useState<{ code: string; product: Product | null } | null>(null)
  const [lookupState, setLookupState] = useState<'idle' | 'loading' | 'not_found' | 'error'>('idle')
  const [lookupMessage, setLookupMessage] = useState('')
  const localProduct = useMemo(() => term ? data.products.find((item) => item.barcode.toLowerCase() === term.toLowerCase() || item.sku.toLowerCase() === term.toLowerCase()) : undefined, [data.products, term])
  const product = resolvedLookup?.code === term ? resolvedLookup.product ?? undefined : localProduct
  const stock = product ? data.inventory.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0) : 0

  // Monitor online/offline cho UI badge + tự kích hoạt sync khi có mạng trở lại
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      forceSyncRef.current = true
      void syncFnRef.current()
    }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Load queue + restore "Mã vừa nhận" từ IndexedDB khi mount
  useEffect(() => {
    if (!user?.id) return
    listGateTransactions(user.id).then((queue) => {
      setOfflineQueue(queue)
      queue.forEach((tx) => {
        if (tx.status === 'SYNCED') addedToBasketRef.current.add(tx.scanEventId)
      })
      const recent = [...queue].sort((a, b) => b.queuedAt - a.queuedAt).slice(0, 8)
      setScanResults(recent.map((tx) => ({
        event: { eventId: tx.scanEventId, sessionId: 'restored', barcode: tx.barcode, format: 'EAN_13' as const, scannedAt: tx.clientTimestamp },
        status: tx.status === 'SYNCED' ? 'new' as const : tx.status === 'DEAD_LETTER' || tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED' ? 'failed' as const : 'pending' as const,
        message: tx.status === 'SYNCED'
          ? `Đã đồng bộ${tx.attemptCount > 1 ? ` (${tx.attemptCount} lần)` : ''}.`
          : tx.status === 'DEAD_LETTER'
            ? (tx.error ?? 'Lỗi vĩnh viễn.')
            : tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED'
              ? 'Phiên đăng nhập hết hạn — cần đăng nhập lại.'
              : 'Chờ đồng bộ.',
      })))
    }).catch(() => { })
  }, [user?.id])

  const refreshQueue = useCallback(async () => {
    if (!user?.id) return
    const queue = await listGateTransactions(user.id).catch(() => [] as GateTransaction[])
    setOfflineQueue(queue)
  }, [user?.id])

  // Cập nhật scanResults sau khi queue thay đổi (chỉ thêm sản phẩm vào basket cho các mục vừa đồng bộ thành công)
  const afterSyncUpdate = useCallback(async (userId: string, newlySyncedEventIds: string[]) => {
    const updated = await listGateTransactions(userId).catch(() => [] as GateTransaction[])
    setOfflineQueue(updated)
    if (newlySyncedEventIds.length > 0) {
      const newlySyncedSet = new Set(newlySyncedEventIds)
      const newlySynced = updated.filter((tx) => tx.status === 'SYNCED' && newlySyncedSet.has(tx.scanEventId))
      for (const tx of newlySynced) {
        try {
          const found = await lookupProduct(tx.barcode)
          if (found && !addedToBasketRef.current.has(tx.scanEventId)) {
            addedToBasketRef.current.add(tx.scanEventId)
            addProduct(found.id, tx.barcode, tx.clientTimestamp)
          }
          setScanResults((prev) => prev.map((r) => {
            if (r.event.eventId !== tx.scanEventId) return r
            return {
              ...r,
              status: 'new' as const,
              productId: found?.id ?? r.productId,
              message: `Đã đồng bộ${tx.attemptCount > 1 ? ` (${tx.attemptCount} lần)` : ''}.`,
            }
          }))
        } catch {
          setScanResults((prev) => prev.map((r) =>
            r.event.eventId === tx.scanEventId
              ? { ...r, status: 'new' as const, message: `Đã đồng bộ${tx.attemptCount > 1 ? ` (${tx.attemptCount} lần)` : ''} (sản phẩm chưa tra cứu được).` }
              : r
          ))
        }
      }
    }
    setScanResults((prev) => prev.map((r) => {
      const tx = updated.find((t) => t.scanEventId === r.event.eventId)
      if (!tx) return r
      if (tx.status === 'DEAD_LETTER') return { ...r, status: 'failed' as const, message: tx.error ?? 'Lỗi vĩnh viễn.' }
      if (tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED') return { ...r, status: 'failed' as const, message: 'Phiên đăng nhập hết hạn — cần đăng nhập lại.' }
      if (tx.status === 'SYNCED' && r.status === 'pending') {
        return { ...r, status: 'new' as const, message: `Đã đồng bộ${tx.attemptCount > 1 ? ` (${tx.attemptCount} lần)` : ''}.` }
      }
      return r
    }))
  }, [lookupProduct, addProduct])

  const syncQueue = useCallback(async () => {
    if (syncLockRef.current || !user?.id) return
    syncLockRef.current = true
    const force = forceSyncRef.current
    forceSyncRef.current = false
    setIsSyncing(true)
    setSyncAuthWarning(false)
    const newlySyncedEventIds: string[] = []
    try {
      const queue = await listGateTransactions(user.id).catch(() => [] as GateTransaction[])
      const now = Date.now()
      // Xử lý FIFO: bao gồm PENDING, SYNCING bị kẹt từ phiên trước, RETRY_WAIT (đến hạn hoặc force), và PAUSED_AUTH khi force
      const pending = queue.filter((tx) =>
        tx.status === 'PENDING' ||
        tx.status === 'SYNCING' ||
        (tx.status === 'RETRY_WAIT' && (force || !tx.retryAt || tx.retryAt <= now)) ||
        ((tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED') && force)
      )
      const apiBase = import.meta.env.VITE_API_BASE_URL?.trim() ?? ''
      for (const tx of pending) {
        const attempt = tx.attemptCount + 1
        try {
          await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
            ...r,
            status: 'SYNCING' as const,
            attemptCount: attempt,
            retryAt: undefined,
            error: undefined,
          }))
          if (!apiBase) {
            await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
              ...r,
              status: 'SYNCED' as const,
              serverTimestamp: new Date().toISOString(),
              retryAt: undefined,
              error: undefined,
            }))
            newlySyncedEventIds.push(tx.scanEventId)
            continue
          }
          const body = await authenticatedRequest<{ id?: string; createdAt?: string }>('/gate-transactions', {
            method: 'POST',
            headers: { 'Idempotency-Key': tx.idempotencyKey },
            body: JSON.stringify({
              idempotency_key: tx.idempotencyKey,
              barcode: tx.barcode,
              quantity: tx.quantity,
              type: tx.type,
              scan_point: tx.scanPoint,
              client_timestamp: tx.clientTimestamp,
              user_id: tx.userId,
            }),
            signal: AbortSignal.timeout(15000),
          })
          await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
            ...r,
            status: 'SYNCED' as const,
            serverTimestamp: body?.createdAt ?? new Date().toISOString(),
            documentId: body?.id,
            retryAt: undefined,
            error: undefined,
          }))
          newlySyncedEventIds.push(tx.scanEventId)
        } catch (error) {
          const status = (error as { status?: number })?.status
          const code = (error as { code?: string })?.code
          const errMessage = error instanceof Error ? error.message : ''
          if (status === 409) {
            await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
              ...r,
              status: 'SYNCED' as const,
              serverTimestamp: new Date().toISOString(),
              retryAt: undefined,
              error: undefined,
            }))
            newlySyncedEventIds.push(tx.scanEventId)
          } else if (status === 401 || code === 'SESSION_EXPIRED' || code === 'INVALID_ACCESS_TOKEN') {
            await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
              ...r,
              status: 'PAUSED_AUTH' as const,
              retryAt: undefined,
              error: 'Phiên đăng nhập hết hạn — cần đăng nhập lại.',
            }))
            setSyncAuthWarning(true)
            notify('Phiên đăng nhập hết hạn. Hàng đợi tạm dừng — hãy đăng nhập lại.', 'error')
            break
          } else if (status === 400 || status === 403 || status === 404 || status === 422) {
            await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
              ...r,
              status: 'DEAD_LETTER' as const,
              retryAt: undefined,
              error: errMessage || `HTTP ${status}`,
            }))
          } else {
            const baseDelay = typeof status === 'number' && status >= 500 ? 1000 : 5000
            const delay = Math.min(60000, baseDelay * Math.pow(2, Math.min(attempt - 1, 6)))
            const label = typeof status === 'number' ? `HTTP ${status}` : 'Lỗi mạng'
            await updateGateTransaction(user.id, tx.idempotencyKey, (r) => ({
              ...r,
              status: 'RETRY_WAIT' as const,
              retryAt: Date.now() + delay,
              error: `${label} — thử lại sau ${Math.round(delay / 1000)}s`,
            }))
          }
        }
      }
    } finally {
      syncLockRef.current = false
      setIsSyncing(false)
      await afterSyncUpdate(user.id, newlySyncedEventIds)
    }
  }, [user?.id, afterSyncUpdate])

  // Cập nhật syncFnRef mỗi khi syncQueue thay đổi để tránh stale closure trong event listener
  useEffect(() => { syncFnRef.current = syncQueue }, [syncQueue])

  // Auto-sync interval 10s + visibilitychange — kích hoạt sync định kỳ dù không có sự kiện online
  useEffect(() => {
    if (!user?.id) return
    const run = () => { void syncFnRef.current() }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        forceSyncRef.current = true
        run()
      }
    }
    const timer = setInterval(run, 10000)
    document.addEventListener('visibilitychange', onVisibility)
    // Khi mount trang: force thử đồng bộ các mục tồn từ phiên trước ngay lập tức
    forceSyncRef.current = true
    run()
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility) }
  }, [user?.id])

  const resolveCode = useCallback(async (code: string) => {
    const normalized = code.trim()
    if (!normalized) return null
    const requestId = ++lookupRequestRef.current
    setValue(normalized)
    setTerm(normalized)
    setResolvedLookup({ code: normalized, product: null })
    setLookupMessage('Đang tra cứu sản phẩm trong kho…')
    setLookupState('loading')
    try {
      const found = await lookupProduct(normalized)
      if (requestId === lookupRequestRef.current) {
        setResolvedLookup({ code: normalized, product: found })
        setLookupState(found ? 'idle' : 'not_found')
        setLookupMessage(found ? '' : 'Mã không tồn tại trong danh mục sản phẩm. Không có sản phẩm mới nào được tạo.')
      }
      return { product: found, failed: false }
    } catch (error) {
      if (requestId === lookupRequestRef.current) {
        setResolvedLookup({ code: normalized, product: null })
        setLookupState('error')
        setLookupMessage(error instanceof Error ? `Không thể tra cứu với backend: ${error.message}` : 'Không thể tra cứu với backend.')
      }
      return { product: null, failed: true }
    }
  }, [lookupProduct])

  const enqueueScan = useCallback(async (event: ScanEvent) => {
    if (!user?.id) return
    const makeUUID = globalThis.crypto?.randomUUID?.bind(globalThis.crypto)
    if (!makeUUID) return
    // Ghi vào IndexedDB ngay lúc quét — kèm đầy đủ idempotency_key, client_timestamp, scan_point, user_id, status
    const tx: GateTransaction = {
      idempotencyKey: makeUUID(),
      scanEventId: event.eventId,
      barcode: event.barcode,
      quantity: 1,
      type: 'Nhập kho',
      scanPoint: 'GATE_A',
      clientTimestamp: event.scannedAt,
      warehouseId: data.warehouses[0]?.id ?? 'unknown',
      partner: '',
      userId: user.id,
      status: 'PENDING',
      attemptCount: 0,
      queuedAt: Date.now(),
    }
    try {
      await persistGateTransaction(tx)
    } catch (err) {
      // Log lỗi thật — chỉ bỏ qua nếu là duplicate scanEventId
      console.error('[enqueueScan] persistGateTransaction thất bại:', err)
    }
    await refreshQueue()
  }, [user?.id, data.warehouses, refreshQueue])

  const handleScan = useCallback((event: ScanEvent): Promise<void> => {
    if (processedEventsRef.current.has(event.eventId)) return scanQueueRef.current
    processedEventsRef.current.add(event.eventId)
    const process = async () => {
      if (event.format === 'QR_CODE' && (/\/scanner\/mobile/i.test(event.barcode) || /[?&](sessionId|mode)=/i.test(event.barcode))) {
        const result: ScanResult = { event, status: 'invalid', message: 'Đây là QR kết nối phiên, không phải barcode sản phẩm.' }
        setScanResults((current) => [result, ...current].slice(0, 8))
        return
      }
      // 1. Ghi vào IndexedDB ngay trước khi gọi bất kỳ API nào
      await enqueueScan(event)
      setScanResults((current) => [{ event, status: 'pending' as const, message: 'Đã lưu vào hàng đợi IndexedDB, đang tra cứu…' }, ...current].slice(0, 8))
      // 2. Tra cứu + thêm vào basket (best-effort — không ảnh hưởng queue)
      try {
        const found = await lookupProduct(event.barcode)
        if (found) {
          if (!addedToBasketRef.current.has(event.eventId)) {
            addedToBasketRef.current.add(event.eventId)
            addProduct(found.id, event.barcode, event.scannedAt)
          }
          setScanResults((current) => current.map((r) =>
            r.event.eventId === event.eventId
              ? { ...r, status: 'new' as const, productId: found.id, message: 'Đã thêm vào danh sách thao tác.' }
              : r
          ))
        } else {
          setScanResults((current) => current.map((r) =>
            r.event.eventId === event.eventId
              ? { ...r, message: 'Chờ đồng bộ — sản phẩm chưa tìm thấy trong danh mục.' }
              : r
          ))
        }
      } catch {
        setScanResults((current) => current.map((r) =>
          r.event.eventId === event.eventId
            ? { ...r, message: 'Chờ đồng bộ — không có mạng để tra cứu.' }
            : r
        ))
      }
      // 3. Thử đồng bộ ngay sau khi quét (nếu đang có mạng)
      void syncFnRef.current()
    }
    const task = scanQueueRef.current.then(process)
    scanQueueRef.current = task.catch(() => undefined)
    return task
  }, [addProduct, lookupProduct, enqueueScan])

  const lookupManually = (event: FormEvent) => {
    event.preventDefault()
    void resolveCode(value)
  }
  const scanWithCamera = (barcode: string, format: Exclude<ScanEvent['format'], 'QR_CODE'>) => {
    setCameraOpen(false)
    void handleScan({ eventId: globalThis.crypto?.randomUUID?.() ?? `camera-${Date.now()}`, sessionId: 'direct-camera-lookup', barcode, format, scannedAt: new Date().toISOString() })
  }
  const addLookupProduct = () => {
    if (!product) return
    const result = addProduct(product.id, term)
    const entry: ScanResult = { event: { eventId: `manual-${Date.now()}`, sessionId: 'desktop-manual', barcode: term, format: 'MANUAL' as const, scannedAt: new Date().toISOString() }, status: result === 'added' ? 'new' : 'duplicate', productId: product.id, message: result === 'added' ? 'Đã thêm vào danh sách thao tác.' : 'Đã cộng thêm 1 vào dòng sản phẩm hiện có.' }
    setScanResults((current) => [entry, ...current].slice(0, 8))
  }
  const exportQueue = (format: 'json' | 'csv') => {
    if (!offlineQueue.length) return
    let content: string
    let mime: string
    let filename: string
    if (format === 'json') {
      content = JSON.stringify(offlineQueue, null, 2)
      mime = 'application/json'
      filename = `offline-queue-${new Date().toISOString().slice(0, 10)}.json`
    } else {
      const headers = ['idempotencyKey', 'barcode', 'quantity', 'type', 'status', 'attemptCount', 'queuedAt', 'clientTimestamp', 'error']
      const rows = offlineQueue.map((tx) => headers.map((h) => JSON.stringify((tx as unknown as Record<string, unknown>)[h] ?? '')).join(','))
      content = '\uFEFF' + [headers.join(','), ...rows].join('\n')
      mime = 'text/csv;charset=utf-8'
      filename = `offline-queue-${new Date().toISOString().slice(0, 10)}.csv`
    }
    const url = URL.createObjectURL(new Blob([content], { type: mime }))
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }
  const totalQuantity = basket.reduce((sum, item) => sum + item.quantity, 0)
  return <div className="page-content">
    <PageHeader eyebrow="TRA CỨU HÀNG HÓA" title="Quét mã vạch" description="Quét bằng camera trên thiết bị này để tra cứu sản phẩm; hoặc ghép nối scanner điện thoại từ xa với máy tính." />
    <div className="barcode-layout">
      <div className="panel barcode-search-panel">
        <div className="barcode-scanner-icon"><ScanLine size={28} /></div>
        <h2>Tra cứu sản phẩm</h2>
        <p>Quét hoặc nhập mã barcode / SKU bên dưới</p>
        <form className="barcode-form" onSubmit={lookupManually}>
          <label className="sr-only" htmlFor="barcode-input">Mã barcode hoặc SKU</label>
          <input id="barcode-input" autoFocus value={value} onChange={(event) => setValue(event.target.value)} placeholder="Ví dụ: 8938501001001" />
          <button className="button button-primary" type="submit" disabled={!value.trim() || lookupState === 'loading'}><Search size={16} />{lookupState === 'loading' ? 'Đang tra cứu…' : 'Tra cứu'}</button>
        </form>
        <div className="barcode-hint">Máy quét USB/Bluetooth hoạt động như bàn phím. Barcode chỉ tra cứu sản phẩm đã có; không tự tạo sản phẩm.</div>
        <div className="barcode-scan-actions">
          <button type="button" className="button button-secondary" onClick={() => setCameraOpen(true)}><Camera size={16} />Quét bằng camera</button>
          {scannerMode === 'api' ? <RemoteScannerButton onScan={handleScan} className="button button-secondary scanner-context-button" /> : <span className="field-help">Ghép nối điện thoại cần backend API; quét trực tiếp bằng camera không cần kết nối.</span>}
        </div>
      </div>
      {term && (product ? <div className="panel barcode-result">
        <div className="result-heading"><StatusBadge tone="success">Đã tìm thấy</StatusBadge><span>{product.barcode}</span></div>
        <div className="barcode-product"><div className="product-avatar avatar-0">{product.name.charAt(0)}</div><div><h2>{product.name}</h2><span>{product.sku} · {product.category}</span></div></div>
        <div className="barcode-stats"><div><span>Tồn kho tổng</span><strong>{stock} {product.unit}</strong></div><div><span>Định mức tối thiểu</span><strong>{product.minStock} {product.unit}</strong></div><div><span>Giá nhập</span><strong>{money.format(product.cost)}</strong></div></div>
        <div className="barcode-warehouse-list">{data.warehouses.map((warehouse) => <div key={warehouse.id}><span>{warehouse.name}</span><strong>{data.inventory.find((item) => item.productId === product.id && item.warehouseId === warehouse.id)?.quantity ?? 0} {product.unit}</strong></div>)}</div>
        <button className="button button-primary" onClick={addLookupProduct}><Plus size={15} />Thêm vào danh sách thao tác</button>
      </div> : <div className="panel barcode-result barcode-not-found">
        <div className="result-heading"><StatusBadge tone={lookupState === 'error' ? 'danger' : lookupState === 'loading' ? 'neutral' : 'warning'}>{lookupState === 'error' ? 'Lỗi tra cứu' : lookupState === 'loading' ? 'Đang tra cứu' : 'Không tìm thấy'}</StatusBadge><span>{term}</span></div>
        <p>{lookupMessage || 'Không tìm thấy sản phẩm theo barcode hoặc SKU. Hãy kiểm tra mã; hệ thống không tự tạo sản phẩm.'}</p>
        {lookupState !== 'loading' && <Link className="button button-secondary" to={`/products?q=${encodeURIComponent(term)}`}>Mở danh mục sản phẩm<ArrowRight size={15} /></Link>}
      </div>)}
    </div>
    <div className="scanner-workspace-grid">
      <section className="panel scanner-basket-panel">
        <div className="scanner-workspace-heading"><div><h2>Danh sách đang thao tác</h2><p>{basket.length} sản phẩm · tổng {totalQuantity} đơn vị · chưa cập nhật tồn kho</p></div>{basket.length > 0 && <button className="scanner-clear-button" onClick={() => { if (window.confirm('Xóa toàn bộ danh sách đang thao tác?')) clear() }}>Xóa danh sách</button>}</div>
        {basket.length ? <><div className="scanner-basket-list">{basket.map((item) => { const productInfo = data.products.find((entry) => entry.id === item.productId); return <div className="scanner-basket-row" key={item.productId}><div className="product-avatar avatar-0">{productInfo?.name.charAt(0)}</div><div className="scanner-basket-name"><strong>{productInfo?.name ?? 'Sản phẩm không còn tồn tại'}</strong><small>{productInfo?.sku} · mã gần nhất {item.barcode}</small></div><div className="scanner-quantity-control"><button aria-label="Giảm số lượng" onClick={() => updateQuantity(item.productId, item.quantity - 1)}><Minus size={13} /></button><input type="number" min="1" value={item.quantity} aria-label={`Số lượng ${productInfo?.name}`} onChange={(event) => updateQuantity(item.productId, Number(event.target.value))} /><button aria-label="Tăng số lượng" onClick={() => updateQuantity(item.productId, item.quantity + 1)}><Plus size={13} /></button></div><button className="icon-button danger-icon" aria-label={`Xóa ${productInfo?.name}`} onClick={() => removeProduct(item.productId)}><Trash2 size={15} /></button></div> })}</div><div className="scanner-basket-footer"><span>Quét trùng sản phẩm sẽ cộng dồn số lượng vào cùng một dòng.</span><div><Link className="button button-secondary" to="/inbound" state={{ openCreate: true }}><ArrowDownLeft size={15} />Tạo phiếu nhập</Link><Link className="button button-primary" to="/outbound" state={{ openCreate: true }}><ArrowUpRight size={15} />Tạo phiếu xuất</Link></div></div></> : <div className="scanner-basket-empty"><ScanLine size={22} /><span>Tra cứu hoặc quét mã sản phẩm đã có để thêm vào danh sách thao tác.</span></div>}
      </section>
      <section className="panel scanner-events-panel"><div className="scanner-workspace-heading"><div><h2>Mã vừa nhận</h2><p>Sự kiện gần nhất trên trang này</p></div><Clock3 size={16} /></div>{scanResults.length ? <div className="scanner-event-list">{scanResults.map((result) => <article className="scanner-event-row" key={result.event.eventId}><span className={`scanner-event-mark ${result.status}`} /><div><strong>{result.event.barcode}</strong><small>{new Date(result.event.scannedAt).toLocaleTimeString('vi-VN')} · {result.event.format}</small><span>{result.message}</span></div><StatusBadge tone={result.status === 'new' ? 'success' : result.status === 'duplicate' ? 'warning' : result.status === 'pending' ? 'warning' : 'danger'}>{result.status === 'new' ? 'Mới' : result.status === 'duplicate' ? 'Cộng dồn' : result.status === 'pending' ? 'Chờ đồng bộ' : result.status === 'failed' ? 'Lỗi backend' : result.status === 'invalid' ? 'Mã không hợp lệ' : 'Không tìm thấy'}</StatusBadge></article>)}</div> : <div className="scanner-basket-empty"><Clock3 size={20} /><span>Chưa nhận mã nào. Dùng camera trực tiếp hoặc scanner từ xa qua QR.</span></div>}</section>
    </div>
    {offlineQueue.length > 0 && (() => {
      const pendingCount = offlineQueue.filter((tx) => tx.status === 'PENDING' || tx.status === 'RETRY_WAIT' || tx.status === 'SYNCING').length
      const syncedCount = offlineQueue.filter((tx) => tx.status === 'SYNCED').length
      const errorCount = offlineQueue.filter((tx) => tx.status === 'DEAD_LETTER' || tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED').length
      const visibleQueue = offlineQueue.filter((tx) => {
        if (queueFilter === 'pending') return tx.status !== 'SYNCED'
        if (queueFilter === 'synced') return tx.status === 'SYNCED'
        return true
      })
      const canForceSync = pendingCount + errorCount > 0
      return (
        <section className="panel scanner-offline-queue">
          <div className="scanner-queue-header">
            <div className="scanner-queue-title">
              <div className="scanner-queue-title-row">
                <h2>Hàng đợi</h2>
                <StatusBadge tone={isOnline ? 'success' : 'danger'}>
                  {isOnline ? <><Wifi size={12} />Trực tuyến</> : <><CloudOff size={12} />Ngoại tuyến</>}
                </StatusBadge>
              </div>
              <p>
                {pendingCount} chờ đồng bộ · {syncedCount} đã đồng bộ
                {errorCount > 0 && <> · <span className="text-danger">{errorCount} lỗi</span></>}
              </p>
            </div>
            <div className="scanner-queue-actions">
              <div className="scanner-queue-tabs" role="tablist" aria-label="Lọc hàng đợi">
                <button type="button" role="tab" aria-selected={queueFilter === 'all'} className={queueFilter === 'all' ? 'active' : ''} onClick={() => setQueueFilter('all')}>
                  Tất cả ({offlineQueue.length})
                </button>
                <button type="button" role="tab" aria-selected={queueFilter === 'pending'} className={queueFilter === 'pending' ? 'active' : ''} onClick={() => setQueueFilter('pending')}>
                  Chờ & lỗi ({pendingCount + errorCount})
                </button>
                <button type="button" role="tab" aria-selected={queueFilter === 'synced'} className={queueFilter === 'synced' ? 'active' : ''} onClick={() => setQueueFilter('synced')}>
                  Đã đồng bộ ({syncedCount})
                </button>
              </div>
              <button
                type="button"
                className={`button ${canForceSync && isOnline ? 'button-primary' : 'button-secondary'} scanner-queue-btn`}
                onClick={() => { forceSyncRef.current = true; void syncFnRef.current() }}
                disabled={isSyncing || !canForceSync}
              >
                <RefreshCw size={14} className={isSyncing ? 'scanner-spin' : ''} />
                {isSyncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
              </button>
              <button type="button" className="button button-secondary scanner-queue-btn" onClick={() => exportQueue('json')} title="Xuất hàng đợi ra JSON">
                <Download size={14} />JSON
              </button>
              <button type="button" className="button button-secondary scanner-queue-btn" onClick={() => exportQueue('csv')} title="Xuất hàng đợi ra CSV">
                <Download size={14} />CSV
              </button>
            </div>
          </div>
          {syncAuthWarning && (
            <div className="scanner-queue-alert" role="alert">
              Phiên đăng nhập hết hạn. Hãy đăng nhập lại để tiếp tục đồng bộ hàng đợi.
            </div>
          )}
          {visibleQueue.length > 0 ? (
            <div className="scanner-queue-list">
              {visibleQueue.map((tx, index) => {
                const isSynced = tx.status === 'SYNCED'
                const isSending = tx.status === 'SYNCING'
                const isWaiting = tx.status === 'RETRY_WAIT'
                const isPausedAuth = tx.status === 'PAUSED_AUTH' || tx.status === 'AUTH_REQUIRED'
                const isError = tx.status === 'DEAD_LETTER' || isPausedAuth
                const statusTone = isSynced ? 'success' : isError ? 'danger' : isSending ? 'blue' : isWaiting ? 'warning' : 'neutral'
                const statusLabel = isSynced ? 'Đã đồng bộ' : tx.status === 'DEAD_LETTER' ? 'Lỗi' : isPausedAuth ? 'Cần đăng nhập' : isSending ? 'Đang gửi…' : isWaiting ? 'Chờ thử lại' : 'Chờ đồng bộ'
                const gateLabel = tx.scanPoint === 'GATE_B' ? 'Cổng B' : 'Cổng A'
                const retryLabel = isWaiting && tx.retryAt && tx.retryAt > Date.now()
                  ? `thử lại lúc ${new Date(tx.retryAt).toLocaleTimeString('vi-VN')}`
                  : null
                const syncedLabel = isSynced && tx.serverTimestamp
                  ? `đồng bộ lúc ${new Date(tx.serverTimestamp).toLocaleTimeString('vi-VN')}`
                  : null
                return (
                  <article className="scanner-queue-row" key={tx.idempotencyKey}>
                    <span className={`scanner-event-mark ${isSynced ? 'new' : isError ? 'failed' : 'pending'}`} />
                    <div className="scanner-queue-row-body">
                      <div className="scanner-queue-row-top">
                        <span className="scanner-queue-order">#{tx.queueOrder ?? index + 1}</span>
                        <strong>{tx.barcode}</strong>
                        <span className="scanner-queue-pill">{tx.type}</span>
                        <span className="scanner-queue-pill">SL: {tx.quantity}</span>
                        <span className="scanner-queue-pill">{gateLabel}</span>
                      </div>
                      <small className="scanner-queue-meta">
                        Quét lúc {new Date(tx.queuedAt).toLocaleTimeString('vi-VN')}
                        {tx.attemptCount > 0 && ` · thử ${tx.attemptCount} lần`}
                        {syncedLabel && ` · ${syncedLabel}`}
                        {retryLabel && ` · ${retryLabel}`}
                      </small>
                      {tx.error && (isWaiting || isError) && (
                        <span className={`scanner-queue-error ${isError ? 'danger' : ''}`}>{tx.error}</span>
                      )}
                    </div>
                    <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="scanner-queue-empty">Không có mục nào trong bộ lọc này.</div>
          )}
        </section>
      )
    })()}
    {cameraOpen && <BarcodeScannerDialog onClose={() => setCameraOpen(false)} onDetected={scanWithCamera} />}
  </div>
}
export function SettingsPage() {
  const { data, resetData } = useWarehouse()
  const [threshold, setThreshold] = useState(() => localStorage.getItem('warehouse-alert-threshold') ?? '1')
  const [saved, setSaved] = useState(false)
  return <div className="page-content"><PageHeader eyebrow="TÙY CHỈNH KHÔNG GIAN LÀM VIỆC" title="Cài đặt" description="Thiết lập tùy chọn giao diện và dữ liệu cho phiên làm việc hiện tại." /><div className="settings-grid"><section className="panel settings-panel"><div className="settings-section-heading"><div className="settings-icon"><Settings size={18} /></div><div><h2>Tùy chọn kho</h2><p>Các thiết lập được lưu cục bộ trong trình duyệt.</p></div></div><label className="settings-field"><span><strong>Hệ số cảnh báo tồn kho</strong><small>Ngưỡng cảnh báo theo bội số mức tồn tối thiểu.</small></span><select value={threshold} onChange={(event) => { setThreshold(event.target.value); setSaved(false) }}><option value="1">Bằng định mức tối thiểu</option><option value="1.5">1,5 lần định mức</option><option value="2">Gấp đôi định mức</option></select></label><button className="button button-primary" onClick={() => { localStorage.setItem('warehouse-alert-threshold', threshold); setSaved(true); notify('Đã lưu tùy chọn trong trình duyệt.') }}>{saved ? 'Đã lưu thiết lập' : 'Lưu thiết lập'}</button></section><section className="panel settings-panel"><div className="settings-section-heading"><div className="settings-icon amber"><RotateCcw size={18} /></div><div><h2>{warehouseApiEnabled ? 'Dữ liệu kho' : 'Dữ liệu demo'}</h2><p>{warehouseApiEnabled ? 'Dữ liệu nghiệp vụ được lưu trong PostgreSQL qua API.' : 'Khôi phục bộ dữ liệu mẫu ban đầu trên thiết bị này.'}</p></div></div><div className="settings-data-stat"><span>Sản phẩm</span><strong>{data.products.length}</strong></div><div className="settings-data-stat"><span>Giao dịch</span><strong>{data.transactions.length}</strong></div><div className="settings-data-stat"><span>Lưu trữ</span><strong>{warehouseApiEnabled ? 'PostgreSQL qua API' : 'Trình duyệt hiện tại'}</strong></div><button className="button button-secondary" disabled={warehouseApiEnabled} onClick={() => { if (window.confirm('Khôi phục dữ liệu demo? Các thay đổi hiện tại trên trình duyệt sẽ bị thay thế.')) { if (resetData()) notify('Đã khôi phục dữ liệu demo.'); else notify('Không thể khôi phục dữ liệu demo khi đang kết nối backend.', 'error') } }}><RotateCcw size={16} />{warehouseApiEnabled ? 'Ỉ dùng trong chế độ demo' : 'Khôi phục demo'}</button></section></div><div className="settings-disclaimer"><ShieldCheck size={17} /><span>Dữ liệu được lưu bằng localStorage của trình duyệt. Đây là bản frontend demo, chưa kết nối PostgreSQL, API hay xác thực bảo mật.</span></div></div>
}

export function AuditLogsPage() {
  const { data } = useWarehouse()
  const logs = [...data.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return <div className="page-content"><PageHeader eyebrow="THEO DÕI THAY ĐỔI" title="Nhật ký hoạt động" description={`Lịch sử thao tác được ghi nhận ${warehouseApiEnabled ? 'trong cơ sở dữ liệu qua API' : 'trong dữ liệu cục bộ'}.`} /><div className="panel list-panel"><div className="panel-heading padded"><div><h2>{logs.length} hoạt động</h2><p>Nhật ký chỉ đọc trên giao diện.</p></div></div><div className="audit-list">{logs.map((item) => <div className="audit-row" key={item.id}><div className="audit-marker" /><div className="audit-message"><strong>{item.message}</strong><span>{item.actor}</span></div><time>{new Date(item.createdAt).toLocaleString('vi-VN')}</time></div>)}{logs.length === 0 && <div className="empty-state">Chưa ghi nhận hoạt động.</div>}</div></div></div>
}
