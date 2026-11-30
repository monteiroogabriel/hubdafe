"use client";

import { useEffect, useId, useState } from "react";
import { brazilStates, normalizeState } from "@/lib/location/brazil";

function citySearchKey(value: string) {
  return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}

export function ServiceLocation({ region, cities: selectedCities, onChange, onPendingChange, errors = {}, online = false }: {
  errors?: Record<string,string>;
  online?: boolean;
  region: string;
  cities: string[];
  onChange: (region: string, cities: string[]) => void;
  onPendingChange: (hasPendingCity: boolean) => void;
}) {
  const [result, setResult] = useState<{ key: string; cities: string[]; status: "ready" | "error" }>({ key: "", cities: [], status: "ready" });
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(selectedCities.length === 0);
  const [message, setMessage] = useState("");
  const id = useId();
  const state = normalizeState(region);

  const key = `${state}:${retry}`;
  const cities = result.key === key ? result.cities : [];
  const status = result.key === key ? result.status : "loading";
  const showCityInput = adding || selectedCities.length === 0;
  const cityError = message || errors.city;
  const query = citySearchKey(draft);
  const suggestions = showCityInput && query.length >= 2
    ? cities.filter(name => {
      const match = citySearchKey(name);
      return match !== query && match.startsWith(query) && !selectedCities.includes(name);
    }).slice(0, 6)
    : [];

  function addCity(value = draft) {
    const city = value.trim().replace(/\s+/g, " ");
    const officialName = cities.find(name => citySearchKey(name) === citySearchKey(city)) ?? city;
    if (!city) { setMessage("Digite o nome de uma cidade."); return; }
    if (selectedCities.some(item => citySearchKey(item) === citySearchKey(city))) {
      setMessage("Essa cidade já foi adicionada."); return;
    }
    if (selectedCities.length >= 30) { setMessage("Você pode adicionar até 30 cidades."); return; }
    onChange(state, [...selectedCities, officialName]);
    setDraft("");
    onPendingChange(false);
    setMessage("");
    setAdding(false);
  }

  useEffect(() => {
    if (!state) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    let active = true;
    fetch(`/api/localidades?estado=${state}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("CITIES_UNAVAILABLE");
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.length || !data.every(item => typeof item?.nome === "string")) throw new Error("INVALID_CITIES");
        if (active) { setResult({ key, cities: data.map(item => item.nome), status: "ready" }); }
      })
      .catch(() => { if (active) setResult({ key, cities: [], status: "error" }); })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [state, key]);

  return <div className="form-grid">
    <label className="field">Estado<select name="region" aria-invalid={!!errors.region} aria-describedby={errors.region?"error-region":undefined} required={!online} value={state} onChange={event => { onChange(event.target.value, []); setDraft(""); onPendingChange(false); setAdding(true); setMessage(""); }}>
      <option value="">Selecione seu estado</option>
      {brazilStates.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
    </select>{errors.region&&<span className="field-error" id="error-region" role="alert">{errors.region}</span>}</label>
    {state && <div>
      <span className="field">Cidades onde atende</span>
      {!!selectedCities.length && <ul aria-label="Cidades adicionadas" style={{listStyle:"none",padding:0,margin:"0 0 14px",display:"grid",gap:8}}>
        {selectedCities.map((city, index) => {
          const error = errors[`city.${index}`];
          const errorId = `${id}-city-error-${index}`;
          return <li key={`${city.toLocaleLowerCase("pt-BR")}-${index}`}>
            <div className="pill" style={{ justifyContent: "space-between", padding: "8px 12px" }}>
              <span>{city} · {state}</span>
              <button type="button" className="subtle-button" aria-label={`Remover ${city}`}
                data-field-error={error ? "" : undefined} aria-describedby={error ? errorId : undefined} onClick={() => {
                  onChange(state, selectedCities.filter((_, position) => position !== index));
                  setMessage("");
                }}>Remover</button>
            </div>
            {error && <span id={errorId} className="field-error" role="alert">{error}</span>}
          </li>;
        })}
      </ul>}
      {showCityInput ? <>
        <label className="field sr-only" htmlFor={`${id}-city`}>Nome da cidade</label>
        <input id={`${id}-city`} name="city" required={!online && selectedCities.length===0} value={draft}
          maxLength={100} autoComplete="off" aria-invalid={!!cityError}
          aria-describedby={cityError ? `${id}-city-error` : undefined}
          placeholder="Digite uma cidade, por exemplo Campinas"
          onChange={event=>{setDraft(event.target.value);onPendingChange(Boolean(event.target.value.trim()));setMessage("");}}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            addCity();
          }} />
        {cityError && <span className="field-error" id={`${id}-city-error`} role="alert">{cityError}</span>}
        {suggestions.length > 0 && <div className="actions" role="group" aria-label="Sugestões de cidades" style={{ marginTop: 8 }}>
          {suggestions.map(name => <button key={name} type="button" className="subtle-button" onClick={() => addCity(name)}>
            {name}
          </button>)}
        </div>}
        <div className="actions" style={{marginTop:8}}><button type="button" className="button small" onClick={() => addCity()}>Adicionar cidade</button>{selectedCities.length>0&&<button type="button" className="subtle-button" onClick={()=>{setAdding(false);setDraft("");onPendingChange(false);setMessage("");}}>Cancelar</button>}</div>
      </> : <>
        <button type="button" className="button secondary small" data-field-error={cityError ? "" : undefined}
          aria-describedby={cityError ? `${id}-city-error` : undefined} onClick={() => setAdding(true)}>
          Adicionar outra cidade
        </button>
        {cityError && <span className="field-error" id={`${id}-city-error`} role="alert">{cityError}</span>}
      </>}
      <p className="fine">Escolha o estado e adicione uma ou mais cidades. Elas serão exibidas no seu perfil e usadas na busca do diretório.</p>
      {status === "error" && <p className="fine" role="status">Não foi possível carregar as sugestões. Você pode digitar a cidade ou <button type="button" className="subtle-button" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>.</p>}
    </div>}
  </div>;
}
