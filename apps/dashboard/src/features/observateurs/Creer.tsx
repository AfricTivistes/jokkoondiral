import { useCreate } from '@refinedev/core';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { QrLien } from '../../components/QrLien';
import { Titre } from '../../components/ui';
import { finDeJournee } from '../../lib/format';

interface Cree {
  code: string;
  bureau_vote: string | null;
  lien: string;
  lien_expire_le: string;
}

export function CreerObservateur() {
  const { mutate, mutation } = useCreate<Cree>();
  const [bureau, setBureau] = useState('');
  const [fin, setFin] = useState('');
  const [telephone, setTelephone] = useState('');
  const [cree, setCree] = useState<Cree | null>(null);

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    mutate(
      { resource: 'observateurs', values: { bureau_vote: bureau, expire_le: finDeJournee(fin), telephone: telephone || undefined }, successNotification: false },
      { onSuccess: ({ data }) => setCree(data) },
    );
  };

  const recommencer = () => {
    setCree(null);
    setTelephone('');
  };

  if (cree) {
    return (
      <>
        <Titre actions={<Link className="btn btn-discret" to="/observateurs">← Liste</Link>}>Observateur créé</Titre>
        <QrLien code={cree.code} bureau={cree.bureau_vote} lien={cree.lien} expire_le={cree.lien_expire_le} />
        <div className="actions non-imprimable">
          <button className="btn btn-principal" onClick={recommencer}>+ Un autre pour ce bureau</button>
          <Link className="btn" to={`/observateurs/${cree.code}`}>Voir la fiche</Link>
        </div>
      </>
    );
  }

  return (
    <>
      <Titre actions={<Link className="btn btn-discret" to="/observateurs">← Liste</Link>}>Nouvel observateur</Titre>
      <form className="carte formulaire" onSubmit={envoyer}>
        <p className="aide">Un pseudonyme (OBS-XXXXXX) est généré : aucun nom n'est enregistré.</p>
        <label>
          Bureau ou lieu de vote
          <input value={bureau} maxLength={100} onChange={(e) => setBureau(e.target.value)} placeholder="ex. École Médina, bureau 12" />
        </label>
        <label>
          Fin d'accès (fin du scrutin)
          <input type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          <span className="aide">Après cette date, ses téléphones sont refusés. Vide : sans limite.</span>
        </label>
        <label>
          Téléphone (facultatif)
          <input type="tel" value={telephone} maxLength={30} onChange={(e) => setTelephone(e.target.value)} placeholder="+221…" autoComplete="off" />
          <span className="aide">Chiffré sur le serveur, jamais réaffiché.</span>
        </label>
        {mutation.error && <p className="etat-erreur" role="alert">{mutation.error.message}</p>}
        <button className="btn btn-principal" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Création…' : 'Créer et afficher le QR'}</button>
      </form>
    </>
  );
}
