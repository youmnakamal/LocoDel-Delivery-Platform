/* LocoDel Care assistant.
   When a customer writes in the Help chat and no admin is answering at that moment, this assistant
   replies after a short "typing…" moment. It reads the REAL order (shop status, rider, rider phone,
   payment method, refund) through the same read-only functions the order page uses, so its answers are
   true for that order. It answers in Arabic when the customer writes in Arabic.
   As soon as an admin replies from the Support inbox, the assistant stays quiet for 15 minutes so the
   person can talk. Nothing is written to the course database. */
const support = require('./support');

const HUMAN_QUIET_MS = 15 * 60 * 1000;
const hhmm = d => { if (!d) return ''; const x = new Date(d); return isNaN(x) ? '' : x.toISOString().slice(11, 16); };
const money = n => Number(n || 0).toFixed(2) + ' EGP';
const isAr = s => /[\u0600-\u06FF]/.test(s || '');

function partLine(p, contacts, ar) {
  const rider = p.rider_name || (ar ? 'المندوب' : 'the rider');
  const c = contacts.find(x => x.suborder_id === p.suborder_id);
  const veh = c && c.vehicle_type ? (ar ? ` (${c.vehicle_type})` : ` on a ${String(c.vehicle_type).toLowerCase()}`) : '';
  const map = ar ? {
    'Pending': 'المحل بيجهّز الطلب دلوقتي، ولسه مفيش مندوب.',
    'Assigned': `${rider}${veh} في الطريق للمحل يستلم الطلب${p.assigned_at ? ' (اتعيّن الساعة ' + hhmm(p.assigned_at) + ')' : ''}.`,
    'Picked Up': `${rider}${veh} استلم الطلب${p.picked_up_at ? ' الساعة ' + hhmm(p.picked_up_at) : ''} وفي الطريق ليك 🛵`,
    'Delivered': `اتسلّم ✓${p.delivered_at ? ' الساعة ' + hhmm(p.delivered_at) : ''}`,
    'Cancelled': 'اتلغى.'
  } : {
    'Pending': 'the shop is preparing it, no rider yet.',
    'Assigned': `${rider}${veh} is on the way to the shop to collect it${p.assigned_at ? ' (assigned at ' + hhmm(p.assigned_at) + ')' : ''}.`,
    'Picked Up': `${rider}${veh} picked it up${p.picked_up_at ? ' at ' + hhmm(p.picked_up_at) : ''} and is on the way to you 🛵`,
    'Delivered': `delivered ✓${p.delivered_at ? ' at ' + hhmm(p.delivered_at) : ''}`,
    'Cancelled': 'cancelled.'
  };
  return `• ${p.business_name}: ${map[p.status] || p.status}`;
}
function statusBlock(ctx, ar) {
  if (!ctx.parts.length) return ar ? 'مش لاقي تفاصيل الطلب ده.' : 'I could not find the parts of this order.';
  return (ar ? `طلب #${ctx.order.order_id} دلوقتي:\n` : `Here is order #${ctx.order.order_id} right now:\n`) + ctx.parts.map(p => partLine(p, ctx.contacts, ar)).join('\n');
}

const RX = {
  human: /\b(human|person|agent|real|manager|someone|staff)\b|موظف|حد يكلمني|بني ?آدم|مدير|شخص/i,
  thanks: /\b(thanks?|thank you|thx|merci|great|perfect)\b|شكر|ميرسي|متشكر|تسلم/i,
  solved: /\b(solved|fixed|all good|that'?s all|bye|nothing else|no thanks)\b|اتحل|خلاص|مفيش حاجة/i,
  refund: /\b(refund|money|charged?|paid|pay|payment|wallet|card|cash|price|expensive)\b|فلوس|استرد|مرتجع|دفع|محفظة|كارت|فيزا|كاش/i,
  rider: /\b(rider|driver|delivery ?man|call|phone|number|contact|whatsapp)\b|مندوب|طيار|دليفري|رقم|اتصل|تليفون|واتس/i,
  cancel: /\bcancel/i,
  cancelAr: /[اأإ]لغ|كنسل/,
  wrong: /\b(missing|forgot|wrong|cold|damaged|broken|spill(ed)?|bad|late food|not fresh|smell)\b|ناقص|نسي|غلط|بارد|مكسور|وحش|باظ|مش طازة/i,
  where: /\b(where|late|when|long|eta|update|status|still|waiting|hour|minutes?)\b|فين|اتأخر|متأخر|امتى|إمتى|وصل|مستني|ساعة|دقيقة/i,
  hello: /^\s*(hi|hello|hey|salam|good (morning|evening))\b|السلام|اهلا|أهلا|هاي|مرحبا/i
};

function compose(text, ticket, ctx) {
  const ar = isAr(text);
  const t = String(text || '');
  const o = ctx.order;
  const cancelled = ctx.parts.filter(p => p.status === 'Cancelled');
  const moving = ctx.parts.filter(p => p.status === 'Picked Up' || p.status === 'Delivered');
  const canCancel = o.status !== 'Cancelled' && !moving.length;
  const withPhone = ctx.contacts.filter(c => c.phone && ctx.parts.some(p => p.suborder_id === c.suborder_id && (p.status === 'Assigned' || p.status === 'Picked Up')));

  if (RX.human.test(t)) {
    ticket.escalated = true;
    return ar ? 'تمام، بلّغت حد من فريقنا ✋ الأدمن شايف المحادثة دي دلوقتي في صندوق الدعم وهيرد عليك هنا. لحد ما يرد، أنا موجود لو محتاج أي حاجة.'
      : 'Of course. I have called a person from our team ✋ An admin can see this conversation in the Support inbox right now and will answer you here. I am still here until then.';
  }
  if (RX.solved.test(t)) return ar ? 'مبسوطين إن المشكلة اتحلت 💛 لو كله تمام، دوس على زرار "اتحلت" تحت عشان نقفل المحادثة وتقيّمنا.'
    : 'Happy it is sorted 💛 If everything is fine, press "It\'s solved" below to close this chat, and tell us how we did.';
  if (RX.thanks.test(t) && t.length < 40) return ar ? 'العفو! في حاجة تانية أقدر أساعدك فيها في الطلب ده؟' : 'You are welcome! Is there anything else I can help with on this order?';

  if (RX.refund.test(t)) {
    const pm = o.payment_method || 'Cash';
    const refunded = Number(o.refunded_amount || 0);
    let s;
    if (ar) {
      s = `الطلب ده اتدفع ${pm === 'Cash' ? 'كاش عند الاستلام' : pm === 'Card' ? 'بالكارت' : 'من المحفظة'}، الإجمالي ${money(o.total_amount)}.`;
      if (refunded > 0) s += ` اترد لك ${money(refunded)} في محفظة LocoDel بتاعتك.`;
      else if (cancelled.length && pm !== 'Cash') s += ' الجزء الملغي فلوسه بترجع لمحفظتك تلقائي.';
      else if (pm === 'Cash') s += ' مفيش فلوس اتسحبت منك قبل الاستلام، فمفيش حاجة محتاجة ترجع.';
      else s += ' لو حاجة اتلغت، فلوسها بترجع لمحفظتك تلقائي. لو اتسحب منك مبلغ غلط، اكتب المبلغ هنا والأدمن هيراجعه.';
    } else {
      s = `This order was paid by ${pm === 'Cash' ? 'cash on delivery' : pm === 'Card' ? 'card' : 'wallet'}, total ${money(o.total_amount)}.`;
      if (refunded > 0) s += ` ${money(refunded)} was already refunded to your LocoDel wallet.`;
      else if (cancelled.length && pm !== 'Cash') s += ' The money for the cancelled part goes back to your wallet automatically.';
      else if (pm === 'Cash') s += ' Nothing was taken from you before delivery, so there is nothing to refund.';
      else s += ' If a part gets cancelled, its money goes back to your wallet automatically. If you were charged the wrong amount, write the amount here and an admin will check it.';
    }
    return s;
  }
  if (RX.rider.test(t)) {
    if (withPhone.length) {
      const lines = withPhone.map(c => { const p = ctx.parts.find(x => x.suborder_id === c.suborder_id); return `• ${p.rider_name || 'Rider'} (${p.business_name}): ${c.phone}${c.plate_no ? (ar ? ' · لوحة ' : ' · plate ') + c.plate_no : ''}`; }).join('\n');
      return (ar ? 'دي بيانات المندوب، تقدر تكلمه أو تبعتله واتساب من صفحة الطلب كمان:\n' : 'Here is your rider. You can also call or WhatsApp from the order page:\n') + lines;
    }
    if (moving.length && moving.every(p => p.status === 'Delivered')) return ar ? 'الطلب اتسلّم خلاص. لو في مشكلة مع المندوب احكيلنا حصل إيه والأدمن هيتابع.' : 'This order is already delivered. If something happened with the rider, tell us what and an admin will follow up.';
    return (ar ? 'لسه مفيش مندوب شايل الطلب ده، أول ما يتعيّن رقمه هيظهر هنا وفي صفحة الطلب.\n' : 'No rider is carrying this order yet. As soon as one is assigned, the phone shows here and on the order page.\n') + statusBlock(ctx, ar);
  }
  if (RX.cancel.test(t) || RX.cancelAr.test(t)) {
    if (o.status === 'Cancelled') return ar ? 'الطلب ده ملغي بالفعل.' : 'This order is already cancelled.';
    return canCancel
      ? (ar ? 'لسه تقدر تلغيه ✓ افتح صفحة الطلب ودوس "Cancel order". لو كان مدفوع بالكارت أو المحفظة، الفلوس بترجع لمحفظتك.' : 'You can still cancel it ✓ Open the order page and press "Cancel order". If you paid by card or wallet, the money goes back to your wallet.')
      : (ar ? 'للأسف مينفعش يتلغي دلوقتي لأن جزء منه اتشال أو اتسلّم بالفعل. لو في مشكلة، احكيلنا والأدمن هيشوف حل.' : 'Sorry, it can no longer be cancelled because part of it was already picked up or delivered. Tell us what is wrong and an admin will find a fix.');
  }
  if (RX.wrong.test(t)) {
    ticket.escalated = true;
    const low = t.toLowerCase();
    const named = ctx.parts.filter(p => String(p.business_name).toLowerCase().split(/\s+/).some(w => w.length > 3 && low.includes(w)));
    const shops = (named.length ? named : ctx.parts).map(p => p.business_name).join(ar ? ' و' : ' and ');
    return ar ? `آسفين جداً على كده 😔 بلّغت ${shops} وحد من فريقنا هيراجع ويرد عليك هنا. ممكن تقولنا بالظبط إيه الصنف اللي فيه مشكلة؟`
      : `I am really sorry about that 😔 I have flagged it to ${shops} and a person from our team will review it and answer here. Which item exactly had the problem?`;
  }
  if (RX.where.test(t) || ticket.topic === 'late' && ticket.messages.filter(m => m.from === 'customer').length <= 1) {
    let s = statusBlock(ctx, ar);
    if (withPhone.length) s += ar ? '\n\nلو عايز تكلم المندوب، اكتب "رقم المندوب".' : '\n\nWant to talk to the rider? Write "rider phone".';
    else if (ctx.parts.every(p => p.status === 'Delivered')) s += ar ? '\n\nلو موصلكش، قولنا والأدمن هيتابع فوراً.' : '\n\nIf it did not reach you, tell us and an admin will look into it right away.';
    return s;
  }
  if (RX.hello.test(t)) return (ar ? 'أهلاً 👋 أنا مساعد LocoDel Care. ' : 'Hi 👋 I am the LocoDel Care assistant. ') + statusBlock(ctx, ar) + (ar ? '\n\nقولي أقدر أساعدك في إيه؟' : '\n\nHow can I help?');
  return (ar ? 'وصلت رسالتك ✓ سجّلتها للفريق.\n' : 'Got it ✓ I have noted this for the team.\n') + statusBlock(ctx, ar)
    + (ar ? '\n\nتقدر تسألني عن: مكان الطلب، رقم المندوب، الفلوس والاسترداد، أو الإلغاء. ولو عايز موظف اكتب "موظف".' : '\n\nYou can ask me where the order is, the rider phone, payment and refunds, or cancelling. Write "person" to talk to our team.');
}

/* Called after a customer message. ctx = { order, parts, contacts } read from the database. */
function reply(ticket, text, ctx, delay) {
  const lastAdmin = [...ticket.messages].reverse().find(m => m.from === 'admin');
  if (lastAdmin && Date.now() - lastAdmin.at < HUMAN_QUIET_MS) return;     // a person is talking now
  if (!ctx || !ctx.order) return;
  const answer = compose(text, ticket, ctx);
  const wait = delay || Math.min(3200, 1300 + answer.length * 6);
  support.typing(ticket, wait);
  setTimeout(() => {
    const t = support.get(ticket.id); if (!t) return;
    const la = [...t.messages].reverse().find(m => m.from === 'admin');
    if (la && la.at > Date.now() - wait - 500) { support.typing(t, 0); return; }   // an admin answered meanwhile
    support.add(t, 'bot', 'LocoDel Care assistant', answer);
    support.typing(t, 0);
  }, wait);
}

module.exports = { reply, compose };
