/**
 * Kitchen Display Controller (KdsController)
 * Thin facade delegating all #view-kds interactions cleanly to unified MiseController (#miseMountKds).
 */
const KdsController = {
  get isActive() { return Boolean(window.MiseController?.isActive); },
  get orders() { return window.MiseController?.orders || []; },

  onEnter() {
    return window.MiseController?.onEnter?.('miseMountKds');
  },
  onLeave() {
    return window.MiseController?.onLeave?.();
  },
  fetchOrders(opts) {
    return window.MiseController?.fetchOrders?.(opts);
  },
  fetchWaiterCalls(opts) {
    return window.MiseController?.fetchWaiterCalls?.(opts);
  },
  toggleSound() {
    return window.MiseController?.toggleSound?.();
  },
  setFilter(f) {
    return window.MiseController?.setFilter?.(f);
  },
  ackWaiterCall(id) {
    return window.MiseController?.ackWaiterCall?.(id);
  },
  updateStatus(id, s) {
    return window.MiseController?.updateStatus?.(id, s);
  },
  settleOrder(id) {
    return window.MiseController?.settleOrder?.(id);
  }
};

window.KdsController = KdsController;
