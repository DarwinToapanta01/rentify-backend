'use client';
import { useState } from 'react';
import { api, mensajeError } from '@/lib/api-client.js';
import { Card, ErrorBox, Field } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';

export default function Profile({ initial, onChange }) {
  const [data, setData] = useState(initial), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const toast = useToast();
  const submit = async event => {
    event.preventDefault(); if (saving) return;
    setSaving(true); setError('');
    const form = new FormData(event.currentTarget);
    try {
      const actualizado = await api('usuarios/me', { method:'PATCH', body:{ nombre:form.get('nombre'), apellido:form.get('apellido'), celular:form.get('celular') } });
      setData(actualizado); onChange?.(actualizado); toast.success('Perfil guardado correctamente.');
    } catch (error) { const mensaje=mensajeError(error); setError(mensaje); toast.error(mensaje); }
    finally { setSaving(false); }
  };
  return <div className="max-w-3xl space-y-5"><div><h1 className="text-3xl font-black">Mi perfil</h1><p className="text-slate-400">Actualice sus datos de contacto.</p></div>{error&&<ErrorBox error={error}/>}<Card title="Datos personales" subtitle="El correo y las credenciales se administran en Auth0"><form onSubmit={submit} className="grid md:grid-cols-2 gap-4"><Field label="Nombre"><input className="field" name="nombre" required maxLength="100" defaultValue={data.nombre||''}/></Field><Field label="Apellido"><input className="field" name="apellido" required maxLength="100" defaultValue={data.apellido||''}/></Field><Field label="Celular"><input className="field" name="celular" required minLength="10" maxLength="10" inputMode="numeric" pattern="[0-9]{10}" title="Ingrese exactamente 10 dígitos" defaultValue={data.celular||''}/></Field><div className="md:col-span-2"><button disabled={saving} className="btn btn-primary">{saving?'Guardando…':'Guardar perfil'}</button></div></form></Card></div>;
}
