--
-- PostgreSQL database dump
--

\restrict bzbXmm7b97vPiGMTekxpSmDWJVkSbUP63AH9EmoLzUslQWKUsXkngx1MuxFEB8z

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

-- Started on 2026-09-04 00:09:31

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 224 (class 1259 OID 16469)
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.audit_logs (
    id integer NOT NULL,
    case_id integer NOT NULL,
    actor character varying NOT NULL,
    action character varying NOT NULL,
    reason text,
    metadata_json text,
    created_at timestamp without time zone
);


ALTER TABLE public.audit_logs OWNER TO postgres;

--
-- TOC entry 223 (class 1259 OID 16468)
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO postgres;

--
-- TOC entry 5037 (class 0 OID 0)
-- Dependencies: 223
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- TOC entry 220 (class 1259 OID 16442)
-- Name: revenue_cases; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.revenue_cases (
    id integer NOT NULL,
    customer_id character varying,
    order_id character varying,
    payment_id character varying,
    original_payment_id character varying,
    recovery_payment_id character varying,
    recovery_link_id character varying,
    recovery_link_url character varying,
    recovered_amount double precision,
    case_type character varying NOT NULL,
    amount double precision NOT NULL,
    failure_reason text,
    recovery_probability double precision,
    expected_recovery double precision,
    recommended_action character varying,
    status character varying,
    attempt_count integer,
    last_action_at timestamp without time zone,
    next_action_at timestamp without time zone,
    stop_reason text,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    recovery_strategy character varying,
    max_attempts integer DEFAULT 3,
    last_action_type character varying
);


ALTER TABLE public.revenue_cases OWNER TO postgres;

--
-- TOC entry 219 (class 1259 OID 16441)
-- Name: revenue_cases_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.revenue_cases_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.revenue_cases_id_seq OWNER TO postgres;

--
-- TOC entry 5038 (class 0 OID 0)
-- Dependencies: 219
-- Name: revenue_cases_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.revenue_cases_id_seq OWNED BY public.revenue_cases.id;


--
-- TOC entry 222 (class 1259 OID 16455)
-- Name: webhook_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.webhook_events (
    id integer NOT NULL,
    razorpay_event_id character varying NOT NULL,
    event_type character varying NOT NULL,
    payload text NOT NULL,
    processed boolean,
    received_at timestamp without time zone
);


ALTER TABLE public.webhook_events OWNER TO postgres;

--
-- TOC entry 221 (class 1259 OID 16454)
-- Name: webhook_events_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.webhook_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.webhook_events_id_seq OWNER TO postgres;

--
-- TOC entry 5039 (class 0 OID 0)
-- Dependencies: 221
-- Name: webhook_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.webhook_events_id_seq OWNED BY public.webhook_events.id;


--
-- TOC entry 4869 (class 2604 OID 16472)
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- TOC entry 4866 (class 2604 OID 16445)
-- Name: revenue_cases id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.revenue_cases ALTER COLUMN id SET DEFAULT nextval('public.revenue_cases_id_seq'::regclass);


--
-- TOC entry 4868 (class 2604 OID 16458)
-- Name: webhook_events id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.webhook_events ALTER COLUMN id SET DEFAULT nextval('public.webhook_events_id_seq'::regclass);


--
-- TOC entry 5031 (class 0 OID 16469)
-- Dependencies: 224
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.audit_logs (id, case_id, actor, action, reason, metadata_json, created_at) FROM stdin;
1	1	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.5, "amount": 100.0}	2026-08-31 16:01:20.206317
2	1	POLICY_ENGINE	STOP	Recovery probability below threshold	{}	2026-08-31 16:01:20.211574
3	2	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TWRQGRnUxlyiHc"}	2026-08-31 16:22:50.461922
4	3	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.7, "amount": 5000.0}	2026-08-31 17:41:10.3299
5	3	POLICY_ENGINE	AUTOMATIC_RECOVERY	Policy conditions satisfied	{}	2026-08-31 17:41:10.338
6	3	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TWSqFuaYtROR8a", "payment_link_url": "https://rzp.io/rzp/fE5yTzl"}	2026-08-31 17:46:08.414325
7	4	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.7, "amount": 5000.0}	2026-08-31 17:47:23.637974
8	4	POLICY_ENGINE	AUTOMATIC_RECOVERY	Policy conditions satisfied	{}	2026-08-31 17:47:23.640441
9	5	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TX3XRY6S1tQp2M", "order_id": "order_TX3XELBTvF3qwr", "amount": 6000.0}	2026-09-02 05:48:19.001287
10	5	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.7, "amount": 6000.0}	2026-09-02 05:48:19.016049
11	5	POLICY_ENGINE	AUTOMATIC_RECOVERY	Policy conditions satisfied	{}	2026-09-02 05:48:19.022579
12	5	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TX45t1NZOdXNf4", "payment_link_url": "https://rzp.io/rzp/DD3V73ys", "amount": 6000.0, "attempt_count": 1}	2026-09-02 06:12:34.224207
13	6	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXD5KUsEWyUXzP", "order_id": "order_TXD56zylJ81gR8", "amount": 10000.0}	2026-09-02 15:00:21.400919
14	6	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.7, "amount": 10000.0}	2026-09-02 15:00:21.430202
15	6	POLICY_ENGINE	AUTOMATIC_RECOVERY	Policy conditions satisfied	{}	2026-09-02 15:00:21.4416
16	6	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TXDEemKadVO0sh", "payment_link_url": "https://rzp.io/rzp/uOFunnp", "amount": 10000.0, "attempt_count": 1}	2026-09-02 15:09:07.162102
17	7	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXDQuNXaHc2sRF", "order_id": "order_TXDQGskrD4Op2Z", "amount": 15000.0}	2026-09-02 15:20:50.284518
18	7	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.7, "amount": 15000.0}	2026-09-02 15:20:50.312039
19	7	POLICY_ENGINE	HUMAN_APPROVAL	Amount exceeds automatic recovery limit	{}	2026-09-02 15:20:50.319453
20	7	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TXDUUXViGgL6iD", "payment_link_url": "https://rzp.io/rzp/04GvGGe", "amount": 15000.0, "attempt_count": 1}	2026-09-02 15:24:06.698833
21	7	RAZORPAY_WEBHOOK	PAYMENT_RECOVERED	Recovery payment captured	{"payment_id": "pay_TXDVdCN6NCNArg", "amount": 15000.0}	2026-09-02 15:25:15.757361
22	8	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXU7a0PHAScHzJ", "order_id": "order_TXU7Ie8kDX2tIV", "amount": 30000.0}	2026-09-03 07:43:29.50805
23	9	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXUBC0yskd5myZ", "order_id": "order_TXUB0e48m0wBVB", "amount": 40000.0}	2026-09-03 07:43:39.688419
24	10	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXUFYTMT27sGEK", "order_id": "order_TXUFKjhRy5Agtc", "amount": 55000.0}	2026-09-03 07:47:47.663732
25	4	RECOVERY_AGENT	PAYMENT_LINK_CREATED	Recovery Payment Link created	{"payment_link_id": "plink_TXUKiu2hgzg9Ev", "payment_link_url": "https://rzp.io/rzp/xjd8Voj", "amount": 5000.0, "attempt_count": 1, "max_attempts": 3, "strategy": null}	2026-09-03 07:52:38.313152
26	4	RECOVERY_AGENT	RECOVERY_STOPPED	Recovery strategy requires manual review: NO_AUTOMATIC_ACTION	{}	2026-09-03 07:55:10.04546
27	4	RECOVERY_POLICY	RECOVERY_STOPPED	Case has already been stopped	{}	2026-09-03 07:56:15.781853
28	4	RECOVERY_AGENT	NEXT_ATTEMPT_SCHEDULED	Next strategy: STANDARD_RECOVERY_LINK	{"score": 0.69, "strategy": "STANDARD_RECOVERY_LINK", "attempt_count": 1, "max_attempts": 3, "next_action_at": "2026-09-04T07:58:12.172964"}	2026-09-03 07:58:12.180268
29	4	RECOVERY_AGENT	ACTION_FAILED	('Connection aborted.', ConnectionResetError(10054, 'An existing connection was forcibly closed by the remote host', None, 10054, None))	{}	2026-09-03 07:58:51.648185
30	11	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXbWFvPixUxJQV", "order_id": "order_TXbW42W4AsqMfM", "amount": 60000.0}	2026-09-03 14:54:27.95926
31	12	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXcIR3bB2qwZQD", "order_id": "order_TXcI4xaeGjNmms", "amount": 65000.0}	2026-09-03 15:40:04.47086
32	13	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXcP0pDaeZ0nE8", "order_id": "order_TXcOmRkXmvZDvQ", "amount": 70000.0}	2026-09-03 15:46:18.595377
33	13	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.4, "amount": 70000.0}	2026-09-03 15:46:18.608525
34	13	POLICY_ENGINE	HUMAN_APPROVAL	Amount exceeds automatic recovery limit	{}	2026-09-03 15:46:18.614048
35	14	WEBHOOK	REVENUE_CASE_CREATED	Payment failure detected	{"payment_id": "pay_TXcepE8jX4epUK", "order_id": "order_TXceezs5XvF1ci", "amount": 5000.0}	2026-09-03 16:01:19.843274
36	14	RECOVERY_ENGINE	SCORE_CALCULATED	Recovery probability calculated	{"score": 0.34, "amount": 5000.0}	2026-09-03 16:01:19.852525
37	14	POLICY_ENGINE	STOP	Recovery probability below threshold	{}	2026-09-03 16:01:19.861123
38	14	RECOVERY_POLICY	RECOVERY_STOPPED	Case has already been stopped	{}	2026-09-03 16:05:56.129751
\.


--
-- TOC entry 5027 (class 0 OID 16442)
-- Dependencies: 220
-- Data for Name: revenue_cases; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.revenue_cases (id, customer_id, order_id, payment_id, original_payment_id, recovery_payment_id, recovery_link_id, recovery_link_url, recovered_amount, case_type, amount, failure_reason, recovery_probability, expected_recovery, recommended_action, status, attempt_count, last_action_at, next_action_at, stop_reason, created_at, updated_at, recovery_strategy, max_attempts, last_action_type) FROM stdin;
8	void@razorpay.com	order_TXU7Ie8kDX2tIV	pay_TXU7a0PHAScHzJ	pay_TXU7a0PHAScHzJ	\N	\N	\N	0	PAYMENT_FAILURE	30000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	\N	\N	\N	SCORING	0	\N	\N	\N	2026-09-03 07:43:29.502913	2026-09-03 07:43:29.515191	\N	3	\N
1	void@razorpay.com	order_TWR0XRsz09k1D2	pay_TWR146ZLi2U8cv	pay_TWR146ZLi2U8cv	\N	\N	\N	0	PAYMENT_FAILURE	100	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.5	50	STANDARD_RECOVERY	STOPPED	0	\N	\N	Recovery probability below threshold	2026-08-31 16:01:20.19671	2026-08-31 16:01:20.209752	\N	3	\N
2	test@example.com	order_test_recovery	pay_test_original	pay_test_original	\N	plink_TWRQGRnUxlyiHc	https://rzp.io/rzp/zFp8zxl	0	PAYMENT_FAILURE	1000	timeout	0.7	700	STANDARD_RECOVERY	ACTION_SENT	1	2026-08-31 16:22:50.454384	\N	\N	2026-08-31 16:21:45.598103	2026-08-31 16:22:50.455596	\N	3	\N
9	void@razorpay.com	order_TXUB0e48m0wBVB	pay_TXUBC0yskd5myZ	pay_TXUBC0yskd5myZ	\N	\N	\N	0	PAYMENT_FAILURE	40000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	\N	\N	\N	SCORING	0	\N	\N	\N	2026-09-03 07:43:39.68479	2026-09-03 07:43:39.693724	\N	3	\N
10	void@razorpay.com	order_TXUFKjhRy5Agtc	pay_TXUFYTMT27sGEK	pay_TXUFYTMT27sGEK	\N	\N	\N	0	PAYMENT_FAILURE	55000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	\N	\N	\N	SCORING	0	\N	\N	\N	2026-09-03 07:47:47.658806	2026-09-03 07:47:47.668199	\N	3	\N
6	void@razorpay.com	order_TXD56zylJ81gR8	pay_TXD5KUsEWyUXzP	pay_TXD5KUsEWyUXzP	\N	plink_TXDEemKadVO0sh	https://rzp.io/rzp/uOFunnp	0	PAYMENT_FAILURE	10000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.7	7000	STANDARD_RECOVERY	AWAITING_PAYMENT	1	2026-09-02 15:09:07.14463	\N	\N	2026-09-02 15:00:21.387436	2026-09-02 15:09:07.156076	\N	3	\N
3	void@razorpay.com	order_TWSjkqeOIJLmKn	pay_TWSk58orwYF1CK	pay_TWSk58orwYF1CK	\N	plink_TWSqFuaYtROR8a	https://rzp.io/rzp/fE5yTzl	0	PAYMENT_FAILURE	5000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.7	3500	STANDARD_RECOVERY	AWAITING_PAYMENT	1	2026-08-31 17:46:08.410119	\N	\N	2026-08-31 17:41:10.308886	2026-08-31 17:46:08.411068	\N	3	\N
11	void@razorpay.com	order_TXbW42W4AsqMfM	pay_TXbWFvPixUxJQV	pay_TXbWFvPixUxJQV	\N	\N	\N	0	PAYMENT_FAILURE	60000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	\N	\N	\N	SCORING	0	\N	\N	\N	2026-09-03 14:54:27.950209	2026-09-03 14:54:27.974412	\N	3	\N
12	void@razorpay.com	order_TXcI4xaeGjNmms	pay_TXcIR3bB2qwZQD	pay_TXcIR3bB2qwZQD	\N	\N	\N	0	PAYMENT_FAILURE	65000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	\N	\N	\N	SCORING	0	\N	\N	\N	2026-09-03 15:40:04.462515	2026-09-03 15:40:04.483125	\N	3	\N
14	void@razorpay.com	order_TXceezs5XvF1ci	pay_TXcepE8jX4epUK	pay_TXcepE8jX4epUK	\N	\N	\N	0	PAYMENT_FAILURE	5000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.34	1700.0000000000002	NO_AUTOMATIC_ACTION	STOPPED	0	\N	\N	Case has already been stopped	2026-09-03 16:01:19.838227	2026-09-03 16:05:56.12702	\N	3	\N
5	void@razorpay.com	order_TX3XELBTvF3qwr	pay_TX3XRY6S1tQp2M	pay_TX3XRY6S1tQp2M	\N	plink_TX45t1NZOdXNf4	https://rzp.io/rzp/DD3V73ys	0	PAYMENT_FAILURE	6000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.7	4200	STANDARD_RECOVERY	AWAITING_PAYMENT	1	2026-09-02 06:12:34.211057	\N	\N	2026-09-02 05:48:18.996431	2026-09-02 06:12:34.21889	\N	3	\N
13	void@razorpay.com	order_TXcOmRkXmvZDvQ	pay_TXcP0pDaeZ0nE8	pay_TXcP0pDaeZ0nE8	\N	\N	\N	0	PAYMENT_FAILURE	70000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.4	28000	NO_AUTOMATIC_ACTION	APPROVAL_REQUIRED	0	\N	\N	\N	2026-09-03 15:46:18.589669	2026-09-03 15:46:18.6119	\N	3	\N
7	void@razorpay.com	order_TXDQGskrD4Op2Z	pay_TXDQuNXaHc2sRF	pay_TXDQuNXaHc2sRF	pay_TXDVdCN6NCNArg	plink_TXDUUXViGgL6iD	https://rzp.io/rzp/04GvGGe	15000	PAYMENT_FAILURE	15000	Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.	0.7	10500	STANDARD_RECOVERY	RECOVERED	1	2026-09-02 15:24:06.686647	\N	\N	2026-09-02 15:20:50.271068	2026-09-02 15:25:15.750683	\N	3	\N
4	void@razorpay.com	order_TWSqkqD5hgestC	pay_TWSr7ZOPVNazxx	pay_TWSr7ZOPVNazxx	\N	plink_TXUKiu2hgzg9Ev	https://rzp.io/rzp/xjd8Voj	0	PAYMENT_FAILURE	5000	timeout	0.7	3500	STANDARD_RECOVERY	EXECUTION_FAILED	1	2026-09-03 07:52:38.302233	2026-09-04 07:58:12.172964	('Connection aborted.', ConnectionResetError(10054, 'An existing connection was forcibly closed by the remote host', None, 10054, None))	2026-08-31 17:47:23.632435	2026-09-03 07:58:51.644141	STANDARD_RECOVERY_LINK	3	STANDARD_RECOVERY
\.


--
-- TOC entry 5029 (class 0 OID 16455)
-- Dependencies: 222
-- Data for Name: webhook_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.webhook_events (id, razorpay_event_id, event_type, payload, processed, received_at) FROM stdin;
1	TWR3Y4FYP1nUuY	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TWR146ZLi2U8cv","entity":"payment","amount":10000,"currency":"INR","status":"failed","order_id":"order_TWR0XRsz09k1D2","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TWR0RDI7mz710E","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788191937}}},"created_at":1788192078}	t	2026-08-31 16:01:20.188628
2	TWSl0VDDNNHE8r	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TWSk58orwYF1CK","entity":"payment","amount":500000,"currency":"INR","status":"failed","order_id":"order_TWSjkqeOIJLmKn","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TWSjhWXd4yukbC","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788198016}}},"created_at":1788198068}	t	2026-08-31 17:41:10.284925
3	TWSra2YeB6U3Kh	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TWSr7ZOPVNazxx","entity":"payment","amount":500000,"currency":"INR","status":"failed","order_id":"order_TWSqkqD5hgestC","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TWSqFuaYtROR8a","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+918779022413","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment has been cancelled. Try again or complete the payment later.","error_source":"customer","error_step":"payment_authentication","error_reason":"payment_cancelled","acquirer_data":{"bank_transaction_id":null},"created_at":1788198416}}},"created_at":1788198441}	t	2026-08-31 17:47:23.627428
4	TWSrvg9Cp8qZgG	payment.captured	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.captured","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TWSrqUatbymnQE","entity":"payment","amount":500000,"currency":"INR","status":"captured","order_id":"order_TWSqkqD5hgestC","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":true,"description":"#TWSqFuaYtROR8a","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+918779022413","notes":[],"fee":12980,"tax":1980,"error_code":null,"error_description":null,"error_source":null,"error_step":null,"error_reason":null,"acquirer_data":{"bank_transaction_id":"2871714"},"created_at":1788198457,"reward":null,"base_amount":500000}}},"created_at":1788198461}	t	2026-08-31 17:47:43.435612
5	TX3gGZ5GczWHKm	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TX3XRY6S1tQp2M","entity":"payment","amount":600000,"currency":"INR","status":"failed","order_id":"order_TX3XELBTvF3qwr","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TX3X9sWd8shSdR","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788327598}}},"created_at":1788328098}	t	2026-09-02 05:48:18.980959
6	TX47kGGbiuMtGF	payment.captured	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.captured","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TX47WeUVWz1tdi","entity":"payment","amount":600000,"currency":"INR","status":"captured","order_id":"order_TX47D6raWKRXKU","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":true,"description":"#TX45t1NZOdXNf4","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917865456787","notes":[],"fee":15576,"tax":2376,"error_code":null,"error_description":null,"error_source":null,"error_step":null,"error_reason":null,"acquirer_data":{"bank_transaction_id":"1282369"},"created_at":1788329647,"reward":null,"base_amount":600000}}},"created_at":1788329659}	t	2026-09-02 06:14:19.821735
7	TXD5OoemIhB331	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXD5KUsEWyUXzP","entity":"payment","amount":1000000,"currency":"INR","status":"failed","order_id":"order_TXD56zylJ81gR8","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXD51qOJEOCxph","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788361217}}},"created_at":1788361220}	t	2026-09-02 15:00:21.356259
8	TXDIfaXjnQTgPI	payment.captured	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.captured","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXDIXeqpfZtyN7","entity":"payment","amount":1000000,"currency":"INR","status":"captured","order_id":"order_TXDEumSFHpgmI5","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":true,"description":"#TXDEemKadVO0sh","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+919876896790","notes":{"type":"revenue_recovery","case_id":"6"},"fee":25960,"tax":3960,"error_code":null,"error_description":null,"error_source":null,"error_step":null,"error_reason":null,"acquirer_data":{"bank_transaction_id":"1777451"},"created_at":1788361967,"reward":null,"base_amount":1000000}}},"created_at":1788361974}	t	2026-09-02 15:12:55.097727
9	TXDR2CJn8eM76O	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXDQuNXaHc2sRF","entity":"payment","amount":1500000,"currency":"INR","status":"failed","order_id":"order_TXDQGskrD4Op2Z","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXDQCopMsrGO7i","card_id":null,"bank":"PUNB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+919867878145","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788362443}}},"created_at":1788362449}	t	2026-09-02 15:20:50.247561
10	TXDVi2GHggYRHm	payment.captured	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.captured","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXDVdCN6NCNArg","entity":"payment","amount":1500000,"currency":"INR","status":"captured","order_id":"order_TXDUgWyx4Es8Ig","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":true,"description":"#TXDUUXViGgL6iD","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+919876896799","notes":{"type":"revenue_recovery","case_id":"7"},"fee":38940,"tax":5940,"error_code":null,"error_description":null,"error_source":null,"error_step":null,"error_reason":null,"acquirer_data":{"bank_transaction_id":"1965678"},"created_at":1788362711,"reward":null,"base_amount":1500000}}},"created_at":1788362715}	t	2026-09-02 15:25:15.737725
11	TXU89kJQXKuOvH	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXU7a0PHAScHzJ","entity":"payment","amount":3000000,"currency":"INR","status":"failed","order_id":"order_TXU7Ie8kDX2tIV","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXU7EmnIalg0SR","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788421212}}},"created_at":1788421244}	f	2026-09-03 07:43:29.489344
12	TXUBEvvlOTv7nY	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXUBC0yskd5myZ","entity":"payment","amount":4000000,"currency":"INR","status":"failed","order_id":"order_TXUB0e48m0wBVB","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXUAvT5UV1kr9z","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788421417}}},"created_at":1788421420}	f	2026-09-03 07:43:39.678185
13	TXUFbfA6WqJ53Q	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXUFYTMT27sGEK","entity":"payment","amount":5500000,"currency":"INR","status":"failed","order_id":"order_TXUFKjhRy5Agtc","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXUFGlFz1IvZ1Z","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788421665}}},"created_at":1788421668}	f	2026-09-03 07:47:47.653095
14	TXbWJDD1pbjTKV	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXbWFvPixUxJQV","entity":"payment","amount":6000000,"currency":"INR","status":"failed","order_id":"order_TXbW42W4AsqMfM","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXbVz0QIG4rnMV","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788447265}}},"created_at":1788447268}	f	2026-09-03 14:54:27.92615
15	TXcIUhyzFUSHu1	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXcIR3bB2qwZQD","entity":"payment","amount":6500000,"currency":"INR","status":"failed","order_id":"order_TXcI4xaeGjNmms","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXcI1Y5Q8eKFzm","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788450002}}},"created_at":1788450005}	f	2026-09-03 15:40:04.434974
16	TXcP57344YyIzu	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXcP0pDaeZ0nE8","entity":"payment","amount":7000000,"currency":"INR","status":"failed","order_id":"order_TXcOmRkXmvZDvQ","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXcOf1Lg6kBGUi","card_id":null,"bank":"CNRB","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917997288602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788450375}}},"created_at":1788450379}	t	2026-09-03 15:46:18.579585
17	TXcewrbWnVqZq4	payment.failed	{"entity":"event","account_id":"acc_TUUk8jPUOsn4m1","event":"payment.failed","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_TXcepE8jX4epUK","entity":"payment","amount":500000,"currency":"INR","status":"failed","order_id":"order_TXceezs5XvF1ci","invoice_id":null,"international":false,"method":"netbanking","amount_refunded":0,"refund_status":null,"captured":false,"description":"#TXcealX7awkVpm","card_id":null,"bank":"BARB_R","wallet":null,"vpa":null,"email":"void@razorpay.com","contact":"+917977286602","notes":[],"fee":null,"tax":null,"error_code":"BAD_REQUEST_ERROR","error_description":"Your payment didn't go through as it was declined by the bank. Try another payment method or contact your bank.","error_source":"bank","error_step":"payment_authorization","error_reason":"payment_failed","acquirer_data":{"bank_transaction_id":null},"created_at":1788451273}}},"created_at":1788451280}	t	2026-09-03 16:01:19.824429
\.


--
-- TOC entry 5040 (class 0 OID 0)
-- Dependencies: 223
-- Name: audit_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.audit_logs_id_seq', 38, true);


--
-- TOC entry 5041 (class 0 OID 0)
-- Dependencies: 219
-- Name: revenue_cases_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.revenue_cases_id_seq', 14, true);


--
-- TOC entry 5042 (class 0 OID 0)
-- Dependencies: 221
-- Name: webhook_events_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.webhook_events_id_seq', 17, true);


--
-- TOC entry 4877 (class 2606 OID 16480)
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- TOC entry 4872 (class 2606 OID 16452)
-- Name: revenue_cases revenue_cases_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.revenue_cases
    ADD CONSTRAINT revenue_cases_pkey PRIMARY KEY (id);


--
-- TOC entry 4875 (class 2606 OID 16466)
-- Name: webhook_events webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_pkey PRIMARY KEY (id);


--
-- TOC entry 4878 (class 1259 OID 16481)
-- Name: ix_audit_logs_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_id ON public.audit_logs USING btree (id);


--
-- TOC entry 4870 (class 1259 OID 16453)
-- Name: ix_revenue_cases_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_revenue_cases_id ON public.revenue_cases USING btree (id);


--
-- TOC entry 4873 (class 1259 OID 16467)
-- Name: ix_webhook_events_razorpay_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_webhook_events_razorpay_event_id ON public.webhook_events USING btree (razorpay_event_id);


-- Completed on 2026-09-04 00:09:31

--
-- PostgreSQL database dump complete
--

\unrestrict bzbXmm7b97vPiGMTekxpSmDWJVkSbUP63AH9EmoLzUslQWKUsXkngx1MuxFEB8z

