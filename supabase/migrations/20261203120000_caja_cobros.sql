-- =====================================================================
-- The Knights · Módulo Caja / Cobros (solo administrador)
-- Pegar COMPLETO en Supabase > SQL Editor y ejecutar una sola vez.
-- Requisito: haber ejecutado 01_blindaje.sql y 02_una_cita_activa.sql.
-- Todo va en una transacción: si algo falla, no se aplica nada.
--
-- Principios:
--  * Nadie (ni admin) escribe en estas tablas directo desde la app: solo por RPC
--    SECURITY DEFINER que validan rol admin y recalculan precios en el servidor.
--  * Un cliente solo puede LEER sus propios pagos y cupones; nunca crearlos.
--  * Todas las fechas de negocio usan America/Mexico_City (paid_at es timestamptz).
-- =====================================================================
BEGIN;

-- ============ 1. Comisión por barbero (privada) ============
ALTER TABLE public.barbers
  ADD COLUMN commission_pct numeric NOT NULL DEFAULT 50
  CONSTRAINT barbers_commission_chk CHECK (commission_pct BETWEEN 0 AND 100);

-- La tabla es de lectura pública: la comisión NO debe ser visible para clientes/anon.
REVOKE SELECT ON public.barbers FROM anon, authenticated;
GRANT SELECT (id, data, created_at, updated_at) ON public.barbers TO anon, authenticated;

-- ============ 2. Tablas ============
CREATE TABLE public.payment_methods (
  code     text PRIMARY KEY,
  label    text NOT NULL,
  sat_code text NOT NULL DEFAULT '99',   -- clave SAT "forma de pago" (para facturar)
  active   boolean NOT NULL DEFAULT true,
  sort     integer NOT NULL DEFAULT 0
);
INSERT INTO public.payment_methods (code, label, sat_code, sort) VALUES
  ('efectivo',        'Efectivo',            '01', 1),
  ('tarjeta_debito',  'Tarjeta de débito',   '28', 2),
  ('tarjeta_credito', 'Tarjeta de crédito',  '04', 3),
  ('transferencia',   'Transferencia',       '03', 4),
  ('otro',            'Otro',                '99', 5);

CREATE TABLE public.cash_sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_by      uuid NOT NULL REFERENCES auth.users(id),
  opened_at      timestamptz NOT NULL DEFAULT now(),
  initial_cash   numeric(12,2) NOT NULL CHECK (initial_cash >= 0),
  closed_at      timestamptz,
  closed_by      uuid REFERENCES auth.users(id),
  expected_total numeric(12,2),
  counted_total  numeric(12,2) CHECK (counted_total IS NULL OR counted_total >= 0),
  difference     numeric(12,2),
  status         text NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta', 'cerrada')),
  notes          text NOT NULL DEFAULT '',
  CONSTRAINT cash_sessions_closed_chk CHECK ((status = 'abierta') = (closed_at IS NULL))
);
-- Solo 1 caja abierta a la vez (garantía dura de la base).
CREATE UNIQUE INDEX cash_sessions_one_open ON public.cash_sessions ((true)) WHERE status = 'abierta';

CREATE TABLE public.coupons (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('corte_gratis', 'cumple')),
  discount_pct    numeric NOT NULL CHECK (discount_pct > 0 AND discount_pct <= 100),
  created_at      timestamptz NOT NULL DEFAULT now(),
  used_at         timestamptz,
  used_payment_id uuid
);
CREATE INDEX coupons_user_active ON public.coupons (user_id) WHERE used_at IS NULL;

CREATE TABLE public.payments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio_number    integer NOT NULL UNIQUE,
  folio           text NOT NULL UNIQUE,                       -- KN-0001
  appointment_id  uuid UNIQUE REFERENCES public.appointments(id),  -- una cita se cobra una sola vez
  user_id         uuid REFERENCES public.profiles(id),        -- null = walk-in anónimo
  barber_id       text NOT NULL REFERENCES public.barbers(id),
  cash_session_id uuid NOT NULL REFERENCES public.cash_sessions(id),
  subtotal        numeric(12,2) NOT NULL CHECK (subtotal >= 0),   -- IVA incluido
  discount        numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tip             numeric(12,2) NOT NULL DEFAULT 0 CHECK (tip >= 0),
  total           numeric(12,2) NOT NULL CHECK (total >= 0),
  payment_method  text NOT NULL REFERENCES public.payment_methods(code),
  amount_received numeric(12,2) NOT NULL CHECK (amount_received >= 0),
  "change"        numeric(12,2) NOT NULL DEFAULT 0 CHECK ("change" >= 0),
  status          text NOT NULL DEFAULT 'paid' CHECK (status = 'paid'),
  paid_at         timestamptz NOT NULL DEFAULT now(),
  coupon_id       uuid REFERENCES public.coupons(id),
  notes           text NOT NULL DEFAULT '',
  CONSTRAINT payments_math_chk CHECK (discount <= subtotal AND total = subtotal - discount + tip
                                      AND amount_received >= total AND "change" = amount_received - total)
);
CREATE INDEX payments_paid_at ON public.payments (paid_at DESC);
CREATE INDEX payments_user ON public.payments (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX payments_session ON public.payments (cash_session_id);
CREATE INDEX payments_barber ON public.payments (barber_id);

ALTER TABLE public.coupons
  ADD CONSTRAINT coupons_used_payment_fk FOREIGN KEY (used_payment_id) REFERENCES public.payments(id);

CREATE TABLE public.payment_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('service', 'product')),
  ref_id     text NOT NULL,
  name       text NOT NULL,
  qty        integer NOT NULL CHECK (qty > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX payment_items_payment ON public.payment_items (payment_id);

CREATE TABLE public.cash_movements (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cash_session_id uuid NOT NULL REFERENCES public.cash_sessions(id),
  type            text NOT NULL CHECK (type IN ('ingreso', 'egreso')),
  amount          numeric(12,2) NOT NULL CHECK (amount > 0),
  reason          text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 300),
  created_by      uuid NOT NULL REFERENCES auth.users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cash_movements_session ON public.cash_movements (cash_session_id);

CREATE TABLE public.invoice_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id    uuid NOT NULL UNIQUE REFERENCES public.payments(id),
  rfc           text NOT NULL CHECK (rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
  nombre_fiscal text NOT NULL CHECK (length(trim(nombre_fiscal)) > 0),
  email         text NOT NULL DEFAULT '',
  regimen       text NOT NULL DEFAULT '',
  uso_cfdi      text NOT NULL DEFAULT 'G03',
  cp            text NOT NULL DEFAULT '' CHECK (cp ~ '^([0-9]{5})?$'),
  status        text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'facturada')),
  facturapi_id  text,
  created_by    uuid NOT NULL REFERENCES auth.users(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ============ 3. Permisos + RLS ============
REVOKE ALL ON public.payment_methods, public.cash_sessions, public.coupons, public.payments,
              public.payment_items, public.cash_movements, public.invoice_requests
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payment_methods, public.cash_sessions, public.coupons, public.payments,
                public.payment_items, public.cash_movements, public.invoice_requests TO authenticated;
-- Los métodos de pago sí son editables directamente por el admin (configurables).
GRANT INSERT, UPDATE, DELETE ON public.payment_methods TO authenticated;
GRANT ALL ON public.payment_methods, public.cash_sessions, public.coupons, public.payments,
             public.payment_items, public.cash_movements, public.invoice_requests TO service_role;

ALTER TABLE public.payment_methods  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_sessions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY methods_admin ON public.payment_methods FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY sessions_admin ON public.cash_sessions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY movements_admin ON public.cash_movements FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY invoices_admin ON public.invoice_requests FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY coupons_read ON public.coupons FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY payments_read ON public.payments FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR (user_id = auth.uid() AND status = 'paid'));
CREATE POLICY payment_items_read ON public.payment_items FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
         OR EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_id AND p.user_id = auth.uid() AND p.status = 'paid'));

-- ============ 4. Sellos + cupón de corte gratis ============
-- Suma 1 sello; al llegar a la meta del Club VIP (studio_settings.vipGoal, 8 por defecto)
-- crea un cupón de corte gratis y reinicia el contador.
CREATE FUNCTION public.award_stamp(_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE goal integer; s integer;
BEGIN
  SELECT coalesce((data->>'vipGoal')::integer, 8) INTO goal FROM public.studio_settings WHERE id = 1;
  goal := greatest(coalesce(goal, 8), 1);
  UPDATE public.profiles SET stamps = stamps + 1 WHERE id = _user RETURNING stamps INTO s;
  IF s IS NOT NULL AND s >= goal THEN
    INSERT INTO public.coupons (user_id, kind, discount_pct) VALUES (_user, 'corte_gratis', 100);
    UPDATE public.profiles SET stamps = s - goal WHERE id = _user;
    RETURN true;
  END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.award_stamp(uuid) FROM PUBLIC, anon, authenticated;

-- Clientes que ya tenían la meta cumplida (la app antigua lo mostraba como cupón activo):
-- se convierten en cupones reales y su contador queda en el remanente.
DO $$
DECLARE goal integer;
BEGIN
  SELECT greatest(coalesce((data->>'vipGoal')::integer, 8), 1) INTO goal FROM public.studio_settings WHERE id = 1;
  goal := coalesce(goal, 8);
  INSERT INTO public.coupons (user_id, kind, discount_pct)
  SELECT p.id, 'corte_gratis', 100 FROM public.profiles p, generate_series(1, p.stamps / goal) WHERE p.stamps >= goal;
  UPDATE public.profiles SET stamps = stamps % goal WHERE stamps >= goal;
END $$;

-- Completar una cita a mano (Agenda) usa la misma regla de sellos/cupón.
CREATE OR REPLACE FUNCTION public.change_knight_appointment(_id uuid, _status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.appointments; admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
  admin := public.has_role(auth.uid(), 'admin');

  SELECT * INTO a FROM public.appointments
  WHERE id = _id AND (user_id = auth.uid() OR admin) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
  IF a.status = _status THEN RETURN; END IF;

  IF a.status <> 'confirmada' OR _status NOT IN ('cancelada', 'completada', 'no asistió') THEN
    RAISE EXCEPTION 'Cambio de estado no permitido';
  END IF;
  IF NOT admin AND (_status <> 'cancelada' OR a.starts_at < now() + interval '2 hours') THEN
    RAISE EXCEPTION 'Solo puedes cancelar hasta 2 horas antes';
  END IF;

  UPDATE public.appointments SET status = _status WHERE id = _id;
  IF _status = 'completada' THEN PERFORM public.award_stamp(a.user_id); END IF;
END $$;
REVOKE ALL ON FUNCTION public.change_knight_appointment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_knight_appointment(uuid, text) TO authenticated, service_role;

-- ============ 5. Caja: abrir / cerrar / movimientos ============
CREATE FUNCTION public.open_cash_session(_initial numeric) RETURNS public.cash_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.cash_sessions;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF _initial IS NULL OR _initial < 0 OR _initial > 1000000 THEN RAISE EXCEPTION 'Fondo inicial no válido'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('knight-cash', 0));
  BEGIN
    INSERT INTO public.cash_sessions (opened_by, initial_cash) VALUES (auth.uid(), round(_initial, 2)) RETURNING * INTO r;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'Ya hay una caja abierta. Ciérrala antes de abrir otra.';
  END;
  RETURN r;
END $$;

CREATE FUNCTION public.add_cash_movement(_type text, _amount numeric, _reason text) RETURNS public.cash_movements
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.cash_sessions; r public.cash_movements;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF _type NOT IN ('ingreso', 'egreso') OR _amount IS NULL OR _amount <= 0 OR _amount > 1000000
     OR _reason IS NULL OR length(trim(_reason)) = 0 OR length(_reason) > 300 THEN
    RAISE EXCEPTION 'Movimiento no válido';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('knight-cash', 0));
  SELECT * INTO s FROM public.cash_sessions WHERE status = 'abierta';
  IF NOT FOUND THEN RAISE EXCEPTION 'Abre la caja antes de registrar movimientos'; END IF;
  INSERT INTO public.cash_movements (cash_session_id, type, amount, reason, created_by)
  VALUES (s.id, _type, round(_amount, 2), trim(_reason), auth.uid()) RETURNING * INTO r;
  RETURN r;
END $$;

-- Esperado en caja = fondo + cobros en efectivo (ya sin cambio) + ingresos - egresos.
CREATE FUNCTION public.cash_expected(_session uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.initial_cash
    + coalesce((SELECT sum(p.total) FROM public.payments p WHERE p.cash_session_id = s.id AND p.payment_method = 'efectivo'), 0)
    + coalesce((SELECT sum(CASE m.type WHEN 'ingreso' THEN m.amount ELSE -m.amount END)
                FROM public.cash_movements m WHERE m.cash_session_id = s.id), 0)
  FROM public.cash_sessions s WHERE s.id = _session
$$;
-- Interna: solo la invoca close_cash_session (SECURITY DEFINER); ningún cliente puede llamarla.
REVOKE ALL ON FUNCTION public.cash_expected(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.close_cash_session(_counted numeric, _notes text DEFAULT '') RETURNS public.cash_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.cash_sessions; v_exp numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF _counted IS NULL OR _counted < 0 OR _counted > 100000000 THEN RAISE EXCEPTION 'Monto contado no válido'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('knight-cash', 0));
  SELECT * INTO s FROM public.cash_sessions WHERE status = 'abierta' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No hay caja abierta'; END IF;
  v_exp := public.cash_expected(s.id);
  UPDATE public.cash_sessions
  SET status = 'cerrada', closed_at = now(), closed_by = auth.uid(), expected_total = v_exp,
      counted_total = round(_counted, 2), difference = round(_counted, 2) - v_exp, notes = left(coalesce(_notes, ''), 1000)
  WHERE id = s.id RETURNING * INTO s;
  RETURN s;
END $$;

-- ============ 6. COBRAR (toda la validación vive aquí) ============
-- _items: [{kind:'service'|'product', ref_id, qty, reservation_id?}] SOLO conceptos extra;
-- si hay cita, su servicio se agrega solo y con el precio de la cita. Los precios nunca vienen del cliente.
CREATE FUNCTION public.process_payment(
  _appointment uuid, _user uuid, _barber text, _items jsonb, _coupon uuid,
  _tip numeric, _method text, _received numeric, _notes text DEFAULT ''
) RETURNS public.payments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  sess public.cash_sessions; a public.appointments; svc jsonb; pr jsonb; res public.reservations; cp public.coupons;
  it jsonb; lines jsonb := '[]'::jsonb;
  v_user uuid; v_barber text; v_kind text; v_ref text; v_name text; v_qty integer; v_price numeric;
  sub numeric := 0; svc_sub numeric := 0; first_svc numeric; disc numeric := 0; tipv numeric; tot numeric;
  recv numeric; chg numeric; num integer; pay public.payments;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Solo administradores pueden cobrar';
  END IF;
  -- Un solo cobro/cierre a la vez: folios consecutivos y sin carreras con el corte de caja.
  PERFORM pg_advisory_xact_lock(hashtextextended('knight-cash', 0));
  SELECT * INTO sess FROM public.cash_sessions WHERE status = 'abierta' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Abre la caja antes de cobrar'; END IF;

  IF _items IS NOT NULL AND jsonb_typeof(_items) <> 'array' THEN RAISE EXCEPTION 'Conceptos no válidos'; END IF;

  IF _appointment IS NOT NULL THEN
    SELECT * INTO a FROM public.appointments WHERE id = _appointment FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
    IF EXISTS (SELECT 1 FROM public.payments WHERE appointment_id = _appointment) THEN
      RAISE EXCEPTION 'Esta cita ya fue cobrada';
    END IF;
    IF a.status <> 'confirmada' THEN RAISE EXCEPTION 'La cita ya no está pendiente de cobro (%).', a.status; END IF;
    v_user := a.user_id; v_barber := a.barber_id;
    SELECT data INTO svc FROM public.services WHERE id = a.service_id;
    lines := lines || jsonb_build_object('kind', 'service', 'ref_id', a.service_id,
      'name', coalesce(svc->>'name', 'Servicio'), 'qty', 1, 'unit_price', a.price);
    sub := a.price; svc_sub := a.price; first_svc := a.price;
  ELSE
    v_user := _user; v_barber := _barber;
    IF v_user IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user) THEN
      RAISE EXCEPTION 'Cliente no encontrado';
    END IF;
  END IF;
  IF v_barber IS NULL OR NOT EXISTS (SELECT 1 FROM public.barbers WHERE id = v_barber) THEN
    RAISE EXCEPTION 'Elige el barbero que atendió';
  END IF;

  FOR it IN SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb)) LOOP
    v_kind := it->>'kind'; v_ref := it->>'ref_id';
    BEGIN v_qty := coalesce((it->>'qty')::integer, 1);
    EXCEPTION WHEN others THEN RAISE EXCEPTION 'Cantidad no válida'; END;
    IF v_qty < 1 OR v_qty > 100 THEN RAISE EXCEPTION 'Cantidad no válida'; END IF;

    IF v_kind = 'service' THEN
      SELECT data INTO pr FROM public.services WHERE id = v_ref;
      IF pr IS NULL THEN RAISE EXCEPTION 'Servicio no válido'; END IF;
    ELSIF v_kind = 'product' THEN
      IF coalesce(it->>'reservation_id', '') <> '' THEN
        -- Producto apartado: el inventario ya se descontó al apartar; solo se consume el apartado.
        SELECT * INTO res FROM public.reservations WHERE id = (it->>'reservation_id')::uuid FOR UPDATE;
        IF NOT FOUND OR res.product_id <> v_ref OR res.user_id IS DISTINCT FROM v_user OR res.quantity < v_qty THEN
          RAISE EXCEPTION 'Apartado no válido para este cliente';
        END IF;
        IF res.quantity = v_qty THEN DELETE FROM public.reservations WHERE id = res.id;
        ELSE UPDATE public.reservations SET quantity = quantity - v_qty WHERE id = res.id; END IF;
        SELECT data INTO pr FROM public.products WHERE id = v_ref;
        IF pr IS NULL THEN RAISE EXCEPTION 'Producto no válido'; END IF;
      ELSE
        SELECT data INTO pr FROM public.products WHERE id = v_ref FOR UPDATE;
        IF pr IS NULL THEN RAISE EXCEPTION 'Producto no válido'; END IF;
        IF (pr->>'stock')::integer < v_qty THEN RAISE EXCEPTION 'No hay suficientes piezas de %', pr->>'name'; END IF;
        UPDATE public.products SET data = jsonb_set(data, '{stock}', to_jsonb((pr->>'stock')::integer - v_qty)) WHERE id = v_ref;
      END IF;
    ELSE
      RAISE EXCEPTION 'Concepto no válido';
    END IF;

    v_price := (pr->>'price')::numeric; v_name := pr->>'name';
    lines := lines || jsonb_build_object('kind', v_kind, 'ref_id', v_ref, 'name', v_name, 'qty', v_qty, 'unit_price', v_price);
    sub := sub + v_price * v_qty;
    IF v_kind = 'service' THEN svc_sub := svc_sub + v_price * v_qty; first_svc := coalesce(first_svc, v_price); END IF;
  END LOOP;

  IF jsonb_array_length(lines) = 0 THEN RAISE EXCEPTION 'No hay conceptos que cobrar'; END IF;

  IF _coupon IS NOT NULL THEN
    SELECT * INTO cp FROM public.coupons WHERE id = _coupon FOR UPDATE;
    IF NOT FOUND OR cp.used_at IS NOT NULL THEN RAISE EXCEPTION 'El cupón no existe o ya fue usado'; END IF;
    IF v_user IS NULL OR cp.user_id <> v_user THEN RAISE EXCEPTION 'El cupón no pertenece a este cliente'; END IF;
    IF first_svc IS NULL THEN RAISE EXCEPTION 'El cupón solo aplica a servicios'; END IF;
    IF cp.kind = 'corte_gratis' THEN disc := first_svc;
    ELSE disc := round(svc_sub * cp.discount_pct / 100, 2); END IF;
    disc := least(disc, sub);
  END IF;

  tipv := round(coalesce(_tip, 0), 2);
  IF tipv < 0 OR tipv > 100000 THEN RAISE EXCEPTION 'Propina no válida'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payment_methods WHERE code = _method AND active) THEN
    RAISE EXCEPTION 'Método de pago no válido';
  END IF;

  sub := round(sub, 2); disc := round(disc, 2);
  tot := sub - disc + tipv;
  IF _method = 'efectivo' THEN
    recv := round(coalesce(_received, 0), 2);
    IF recv < tot THEN RAISE EXCEPTION 'El monto recibido no cubre el total (%).', tot; END IF;
  ELSE
    recv := tot;
  END IF;
  chg := recv - tot;

  SELECT coalesce(max(folio_number), 0) + 1 INTO num FROM public.payments;
  INSERT INTO public.payments (folio_number, folio, appointment_id, user_id, barber_id, cash_session_id,
    subtotal, discount, tip, total, payment_method, amount_received, "change", coupon_id, notes)
  VALUES (num, 'KN-' || lpad(num::text, 4, '0'), _appointment, v_user, v_barber, sess.id,
    sub, disc, tipv, tot, _method, recv, chg, _coupon, left(coalesce(_notes, ''), 500))
  RETURNING * INTO pay;

  INSERT INTO public.payment_items (payment_id, kind, ref_id, name, qty, unit_price)
  SELECT pay.id, x.kind, x.ref_id, x.name, x.qty, x.unit_price
  FROM jsonb_to_recordset(lines) AS x(kind text, ref_id text, name text, qty integer, unit_price numeric);

  IF _coupon IS NOT NULL THEN
    UPDATE public.coupons SET used_at = now(), used_payment_id = pay.id WHERE id = _coupon;
  END IF;
  IF _appointment IS NOT NULL THEN
    -- Cierra la cita (libera el bloqueo de "1 cita activa") y suma el sello / genera el cupón.
    UPDATE public.appointments SET status = 'completada' WHERE id = _appointment;
    PERFORM public.award_stamp(v_user);
  END IF;
  RETURN pay;
END $$;

-- ============ 7. Cupones, comisiones y facturas ============
CREATE FUNCTION public.admin_issue_coupon(_user uuid, _kind text, _pct numeric) RETURNS public.coupons
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.coupons;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF _kind NOT IN ('corte_gratis', 'cumple') OR _pct IS NULL OR _pct <= 0 OR _pct > 100 THEN RAISE EXCEPTION 'Cupón no válido'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user) THEN RAISE EXCEPTION 'Cliente no encontrado'; END IF;
  INSERT INTO public.coupons (user_id, kind, discount_pct)
  VALUES (_user, _kind, CASE WHEN _kind = 'corte_gratis' THEN 100 ELSE _pct END) RETURNING * INTO r;
  RETURN r;
END $$;

CREATE FUNCTION public.get_barber_commissions() RETURNS TABLE (barber_id text, commission_pct numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  RETURN QUERY SELECT b.id, b.commission_pct FROM public.barbers b;
END $$;

CREATE FUNCTION public.set_barber_commission(_barber text, _pct numeric) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF _pct IS NULL OR _pct < 0 OR _pct > 100 THEN RAISE EXCEPTION 'La comisión debe estar entre 0 y 100'; END IF;
  UPDATE public.barbers SET commission_pct = round(_pct, 2) WHERE id = _barber;
  IF NOT FOUND THEN RAISE EXCEPTION 'Barbero no encontrado'; END IF;
END $$;

CREATE FUNCTION public.create_invoice_request(
  _payment uuid, _rfc text, _nombre text, _email text, _regimen text, _uso text, _cp text
) RETURNS public.invoice_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.invoice_requests;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payments WHERE id = _payment) THEN RAISE EXCEPTION 'Cobro no encontrado'; END IF;
  IF upper(trim(coalesce(_rfc, ''))) !~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' THEN RAISE EXCEPTION 'RFC no válido'; END IF;
  IF length(trim(coalesce(_nombre, ''))) = 0 THEN RAISE EXCEPTION 'Falta el nombre o razón social'; END IF;
  BEGIN
    INSERT INTO public.invoice_requests (payment_id, rfc, nombre_fiscal, email, regimen, uso_cfdi, cp, created_by)
    VALUES (_payment, upper(trim(_rfc)), trim(_nombre), trim(coalesce(_email, '')), trim(coalesce(_regimen, '')),
            coalesce(nullif(trim(_uso), ''), 'G03'), trim(coalesce(_cp, '')), auth.uid())
    RETURNING * INTO r;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Ese cobro ya tiene una solicitud de factura';
  WHEN check_violation THEN RAISE EXCEPTION 'Datos fiscales no válidos (revisa RFC y código postal)';
  END;
  RETURN r;
END $$;

CREATE FUNCTION public.mark_invoice_facturada(_id uuid, _facturapi_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo administradores'; END IF;
  UPDATE public.invoice_requests SET status = 'facturada', facturapi_id = _facturapi_id WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no encontrada'; END IF;
END $$;

-- Cada RPC: sin acceso público/anónimo; solo sesiones autenticadas (y dentro, solo admin).
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.open_cash_session(numeric)',
    'public.add_cash_movement(text,numeric,text)',
    'public.close_cash_session(numeric,text)',
    'public.process_payment(uuid,uuid,text,jsonb,uuid,numeric,text,numeric,text)',
    'public.admin_issue_coupon(uuid,text,numeric)',
    'public.get_barber_commissions()',
    'public.set_barber_commission(text,numeric)',
    'public.create_invoice_request(uuid,text,text,text,text,text,text)',
    'public.mark_invoice_facturada(uuid,text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END $$;

COMMIT;

-- ============ Comprobación rápida (opcional, después de ejecutar) ============
-- SELECT code, label FROM public.payment_methods ORDER BY sort;
-- SELECT proname FROM pg_proc WHERE proname IN ('process_payment','open_cash_session','close_cash_session');
-- SELECT user_id, kind, discount_pct FROM public.coupons WHERE used_at IS NULL;
