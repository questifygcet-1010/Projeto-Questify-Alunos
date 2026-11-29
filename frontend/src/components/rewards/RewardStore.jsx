'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getRewardCatalog,
  getWalletBalance,
  redeemReward,
  validateRewardRedemption,
} from '@/services/rewards';
import styles from './RewardStore.module.css';

const CATEGORIES = [
  { id: 'TODAS', label: 'Todas' },
  { id: 'IMPULSOS', label: 'Impulsos' },
  { id: 'PROTECAO_SEQUENCIA', label: 'Sequência' },
  { id: 'PRAZOS', label: 'Prazos' },
];

const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.filter(({ id }) => id !== 'TODAS').map(({ id, label }) => [id, label]),
);

const DEMO_INITIAL_BALANCE = 600;
const DEMO_REWARDS = [
  {
    id: 'demo-xp-dobro',
    nome: 'XP em dobro (24 h)',
    descricao: 'Dobra o XP ganho ao concluir quests durante 24 horas.',
    custoGold: 150,
    categoria: 'IMPULSOS',
    limiteSemanal: 2,
    estoque: 8,
  },
  {
    id: 'demo-protecao-sequencia',
    nome: 'Proteção de sequência',
    descricao: 'Mantenha sua sequência mesmo se tirar um dia de descanso.',
    custoGold: 150,
    categoria: 'PROTECAO_SEQUENCIA',
    limiteSemanal: 3,
    estoque: 5,
  },
  {
    id: 'demo-recuperar-sequencia',
    nome: 'Recuperar sequência',
    descricao: 'Recupere uma sequência perdida e continue avançando.',
    custoGold: 300,
    categoria: 'PROTECAO_SEQUENCIA',
    limiteSemanal: 2,
    estoque: 3,
  },
  {
    id: 'demo-prorrogacao-prazo',
    nome: 'Prorrogação de prazo (24 h)',
    descricao: 'Ganhe mais 24 horas para concluir uma quest aberta.',
    custoGold: 100,
    categoria: 'PRAZOS',
    limiteSemanal: 2,
    estoque: 10,
  },
];

function formatGold(value) {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function getErrorMessage(error) {
  if (error?.code === 'INSUFFICIENT_GOLD') return 'Seu saldo mudou e não é mais suficiente para este resgate.';
  if (error?.code === 'REWARD_UNAVAILABLE') return 'Esta recompensa acabou de ficar indisponível. Atualize a loja.';
  if (error?.code === 'UNAUTHENTICATED') return 'Sua sessão expirou. Entre novamente para resgatar recompensas.';
  return error?.message || 'Não foi possível concluir a operação. Tente novamente.';
}

function GoldIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <path d="M12 6.5v11M14.7 8.5c-.6-.7-1.5-1-2.7-1-1.4 0-2.4.7-2.4 1.8 0 2.8 5.1 1.2 5.1 4.1 0 1.2-1.1 2.1-2.7 2.1-1.2 0-2.3-.4-3-1.2" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3.5 19.2 12.8 28.5 16l-9.3 3.2L16 28.5l-3.2-9.3L3.5 16l9.3-3.2L16 3.5Z" fill="currentColor" />
      <path d="m25.4 3 .9 2.7L29 6.6l-2.7.9-.9 2.7-.9-2.7-2.7-.9 2.7-.9.9-2.7Z" fill="currentColor" />
    </svg>
  );
}

function RewardCard({ reward, balance, balanceReady, busy, onRedeem }) {
  const unavailable = reward.estoque <= 0;
  const insufficient = balance !== null && balance < reward.custoGold;
  const disabled = unavailable || insufficient || !balanceReady || busy;

  return (
    <article className={styles.card}>
      <div className={styles.cardTop}>
        <span className={styles.category}>{CATEGORY_LABELS[reward.categoria] || 'Recompensa'}</span>
        <span className={`${styles.stock} ${unavailable ? styles.stockEmpty : ''}`}>
          {unavailable ? 'Esgotado' : `${reward.estoque} disponíveis`}
        </span>
      </div>
      <div className={styles.rewardIcon}><SparkleIcon /></div>
      <h3 className={styles.rewardName}>{reward.nome}</h3>
      <p className={styles.description}>{reward.descricao}</p>
      {reward.limiteSemanal && (
        <p className={styles.limit}>Limite: {reward.limiteSemanal} por semana</p>
      )}
      <div className={styles.cardBottom}>
        <span className={styles.price}>
          <GoldIcon className={styles.goldIcon} />
          {formatGold(reward.custoGold)}
          <span>Gold</span>
        </span>
        <button
          type="button"
          className={styles.redeemButton}
          disabled={disabled}
          onClick={() => onRedeem(reward)}
          title={unavailable ? 'Recompensa esgotada' : insufficient ? 'Saldo insuficiente' : undefined}
        >
          {unavailable ? 'Esgotado' : !balanceReady ? 'Saldo indisponível' : insufficient ? 'Gold insuficiente' : 'Resgatar'}
        </button>
      </div>
    </article>
  );
}

function ConfirmationDialog({ selection, submitting, onClose, onConfirm }) {
  const confirmRef = useRef(null);

  useEffect(() => {
    confirmRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const isComplete = selection.stage === 'complete';
  return (
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="redemption-title"
        aria-describedby="redemption-description"
      >
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          disabled={submitting}
          aria-label="Fechar confirmação"
        >
          ×
        </button>
        <div className={styles.dialogIcon}><SparkleIcon /></div>
        <p className={styles.dialogEyebrow}>{isComplete ? 'Resgate confirmado' : 'Confirme seu resgate'}</p>
        <h2 id="redemption-title">{isComplete ? 'Recompensa resgatada!' : selection.reward.nome}</h2>
        <p id="redemption-description" className={styles.dialogDescription}>
          {isComplete
            ? selection.demo
              ? 'Este foi um resgate de demonstração. Nenhum Gold ou estoque real foi alterado.'
              : 'O custo foi debitado do seu saldo. Sua recompensa já está registrada.'
            : selection.reward.descricao}
        </p>
        <div className={styles.receipt}>
          <div><span>Custo</span><strong><GoldIcon className={styles.goldIcon} /> {formatGold(selection.reward.custoGold)} Gold</strong></div>
          <div><span>Saldo após o resgate</span><strong>{isComplete ? `${formatGold(selection.result.balance)} Gold` : `${formatGold(selection.validation.balance - selection.reward.custoGold)} Gold`}</strong></div>
          {isComplete && selection.result.id && !selection.demo && <div><span>Resgate</span><strong>#{selection.result.id}</strong></div>}
        </div>
        {selection.error && <p className={styles.dialogError} role="alert">{selection.error}</p>}
        {isComplete ? (
          <button type="button" className={styles.primaryButton} onClick={onClose} ref={confirmRef}>Voltar à loja</button>
        ) : (
          <div className={styles.dialogActions}>
            <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={submitting}>Cancelar</button>
            <button type="button" className={styles.primaryButton} onClick={onConfirm} disabled={submitting} ref={confirmRef}>
              {submitting ? 'Resgatando…' : 'Confirmar resgate'}
            </button>
          </div>
        )}
        {!isComplete && (
          <p className={styles.idempotencyNote}>
            {selection.demo
              ? 'Demonstração: a confirmação altera apenas os valores desta tela.'
              : 'O saldo e o estoque serão atualizados juntos após a confirmação.'}
          </p>
        )}
      </section>
    </div>
  );
}

export default function RewardStore() {
  const [rewards, setRewards] = useState([]);
  const [balance, setBalance] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [balanceError, setBalanceError] = useState('');
  const [catalogDemo, setCatalogDemo] = useState(false);
  const [balanceDemo, setBalanceDemo] = useState(false);
  const [category, setCategory] = useState('TODAS');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [selection, setSelection] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadStore = useCallback(async () => {
    setCatalogLoading(true);
    setBalanceLoading(true);
    setCatalogError('');
    setBalanceError('');

    const [catalogResult, balanceResult] = await Promise.allSettled([
      getRewardCatalog(),
      getWalletBalance(),
    ]);

    if (catalogResult.status === 'fulfilled' && balanceResult.status === 'fulfilled') {
      setRewards(catalogResult.value);
      setBalance(balanceResult.value);
      setCatalogDemo(false);
      setBalanceDemo(false);
    } else {
      setRewards(DEMO_REWARDS.map((reward) => ({ ...reward })));
      setCatalogDemo(true);
      setBalance(DEMO_INITIAL_BALANCE);
      setBalanceDemo(true);
    }

    setCatalogLoading(false);
    setBalanceLoading(false);
  }, []);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const filteredRewards = useMemo(() => rewards.filter((reward) => {
    const matchesCategory = category === 'TODAS' || reward.categoria === category;
    const query = search.trim().toLocaleLowerCase('pt-BR');
    const matchesSearch = !query
      || reward.nome.toLocaleLowerCase('pt-BR').includes(query)
      || reward.descricao.toLocaleLowerCase('pt-BR').includes(query);
    return matchesCategory && matchesSearch;
  }), [category, rewards, search]);
  const demoMode = catalogDemo || balanceDemo;

  const closeDialog = useCallback(() => {
    if (!submitting) setSelection(null);
  }, [submitting]);

  async function beginRedemption(reward) {
    setNotice('');
    setSubmitting(true);
    if (demoMode) {
      setSelection({
        reward,
        validation: { balance },
        idempotencyKey: '',
        stage: 'confirm',
        error: '',
        demo: true,
      });
      setSubmitting(false);
      return;
    }

    try {
      const validation = await validateRewardRedemption(reward.id);
      setSelection({
        reward,
        validation,
        idempotencyKey: window.crypto.randomUUID(),
        stage: 'confirm',
        error: '',
      });
    } catch (error) {
      setNotice(getErrorMessage(error));
      if (error?.code === 'INSUFFICIENT_GOLD' || error?.code === 'REWARD_UNAVAILABLE') loadStore();
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmRedemption() {
    if (!selection || submitting) return;
    setSubmitting(true);
    setSelection((current) => ({ ...current, error: '' }));
    if (selection.demo) {
      const newBalance = balance - selection.reward.custoGold;
      const rewardId = selection.reward.id;
      setBalance(newBalance);
      setRewards((current) => current.map((reward) => (
        reward.id === rewardId ? { ...reward, estoque: Math.max(0, reward.estoque - 1) } : reward
      )));
      setSelection((current) => ({
        ...current,
        result: { balance: newBalance },
        stage: 'complete',
      }));
      setNotice(`${selection.reward.nome} resgatada na demonstração.`);
      setSubmitting(false);
      return;
    }

    try {
      const result = await redeemReward(selection.reward.id, selection.idempotencyKey);
      setBalance(result.balance);
      if (Number.isSafeInteger(result.estoque)) {
        setRewards((current) => current.map((reward) => (
          reward.id === selection.reward.id ? { ...reward, estoque: result.estoque } : reward
        )));
      } else {
        loadStore();
      }
      setSelection((current) => ({ ...current, result, stage: 'complete' }));
      setNotice(`${selection.reward.nome} resgatada com sucesso.`);
    } catch (error) {
      setSelection((current) => ({ ...current, error: getErrorMessage(error) }));
      if (error?.code === 'INSUFFICIENT_GOLD' || error?.code === 'REWARD_UNAVAILABLE') loadStore();
    } finally {
      setSubmitting(false);
    }
  }

  function startDemo() {
    setRewards(DEMO_REWARDS.map((reward) => ({ ...reward })));
    setBalance(DEMO_INITIAL_BALANCE);
    setCatalogDemo(true);
    setBalanceDemo(true);
    setCatalogError('');
    setBalanceError('');
    setNotice('Demonstração iniciada. Você tem 600 Gold para testar.');
  }

  return (
    <div className={styles.store}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Use seu Gold</p>
          <h1>Loja de recompensas</h1>
          <p className={styles.subtitle}>Troque suas conquistas por vantagens para sua jornada.</p>
        </div>
        <aside className={styles.balanceCard} aria-label="Seu saldo de Gold">
          <span className={styles.balanceIcon}><GoldIcon className={styles.goldIcon} /></span>
          <span className={styles.balanceCopy}>
            <span>Seu saldo</span>
            <strong aria-live="polite">
              {balanceLoading ? '…' : balance === null ? 'Indisponível' : `${formatGold(balance)} Gold`}
            </strong>
          </span>
          <Link className={styles.earnLink} href="/quests">Ganhar Gold</Link>
        </aside>
      </header>

      {demoMode && (
        <aside className={styles.demoBanner} role="status">
          <span>
            <strong>Modo demonstração</strong>
            <span> Recompensas e Gold de exemplo. Resgates não alteram sua conta nem o banco.</span>
          </span>
          <button
            type="button"
            onClick={() => {
              startDemo();
            }}
          >
            Reiniciar demo
          </button>
          <button type="button" onClick={loadStore}>
            Tentar conexão real
          </button>
        </aside>
      )}

      {balanceError && (
        <div className={styles.inlineError} role="alert">
          <span>{balanceError}</span>
          <button type="button" onClick={loadStore}>Tentar novamente</button>
        </div>
      )}
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      <section className={styles.catalog} aria-labelledby="catalog-title">
        <div className={styles.catalogHeading}>
          <div>
            <h2 id="catalog-title">Recompensas disponíveis</h2>
            <p>Escolha um benefício e confirme o resgate.</p>
          </div>
          <label className={styles.search}>
            <span className={styles.visuallyHidden}>Buscar recompensas</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar recompensa" />
          </label>
        </div>

        <div className={styles.filters} role="group" aria-label="Filtrar por categoria">
          {CATEGORIES.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`${styles.filter} ${category === item.id ? styles.filterActive : ''}`}
              aria-pressed={category === item.id}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
          {!catalogLoading && <span className={styles.resultCount}>{filteredRewards.length} {filteredRewards.length === 1 ? 'item' : 'itens'}</span>}
        </div>

        {catalogLoading ? (
          <div className={styles.grid} aria-label="Carregando recompensas" aria-busy="true">
            {Array.from({ length: 4 }, (_, index) => <div className={styles.skeleton} key={index} />)}
          </div>
        ) : catalogError ? (
          <div className={styles.emptyState} role="alert">
            <h3>Não foi possível carregar a loja</h3>
            <p>{catalogError}</p>
            <button type="button" className={styles.primaryButton} onClick={loadStore}>Tentar novamente</button>
          </div>
        ) : filteredRewards.length ? (
          <div className={styles.grid}>
            {filteredRewards.map((reward) => (
              <RewardCard
                key={reward.id}
                reward={reward}
                balance={balance}
                balanceReady={!balanceLoading && Number.isSafeInteger(balance)}
                busy={submitting}
                onRedeem={beginRedemption}
              />
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><SparkleIcon /></div>
            <h3>{rewards.length ? 'Nenhuma recompensa encontrada' : 'A loja está sendo preparada'}</h3>
            <p>{rewards.length ? 'Tente outra busca ou categoria.' : 'As recompensas aparecerão aqui assim que o catálogo for publicado.'}</p>
            {rewards.length > 0 && <button type="button" className={styles.secondaryButton} onClick={() => { setSearch(''); setCategory('TODAS'); }}>Limpar filtros</button>}
            {!rewards.length && !demoMode && (
              <button type="button" className={styles.primaryButton} onClick={startDemo}>Experimentar demonstração</button>
            )}
          </div>
        )}
      </section>

      {selection && (
        <ConfirmationDialog
          selection={selection}
          submitting={submitting}
          onClose={closeDialog}
          onConfirm={confirmRedemption}
        />
      )}
    </div>
  );
}
