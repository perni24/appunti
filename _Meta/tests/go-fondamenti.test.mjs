import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { parseNote } from "../../site/scripts/vault.mjs";

function blocchiDiCodice(nota, lang) {
  const { tree } = parseNote("Programmazione/Go/Pagine/" + nota + ".md");
  return tree.children.filter((n) => n.type === "code" && n.lang === lang)
    .map((n) => n.value);
}

function esempio(nota, lang = "go") {
  const blocchi = blocchiDiCodice(nota, lang);
  assert.equal(blocchi.length, 1);
  return blocchi[0];
}

function ambiente(t, opzioniEnv = {}) {
  const base = realpathSync(tmpdir());
  const cwd = mkdtempSync(join(base, "appunti-go-test-"));
  t.after(() => {
    assert.equal(dirname(realpathSync(cwd)), base);
    rmSync(cwd, { recursive: true, force: true });
  });
  const env = {
    ...process.env,
    GOWORK: "off",
    GOTOOLCHAIN: "local",
    GOPROXY: "off",
    CGO_ENABLED: process.env.APPUNTI_GO_RACE === "1" ? "1" : "0",
    ...opzioniEnv,
  };
  const run = (bin, args, dir = cwd) =>
    execFileSync(bin, args, {
      cwd: dir,
      env,
      encoding: "utf8",
      timeout: 120_000,
      stdio: ["ignore", "pipe", "pipe"],
    })
      .replaceAll("\r\n", "\n")
      .trim();
  const goIn = (dir, ...args) =>
    run(process.env.APPUNTI_GO_BIN || "go", args, join(cwd, dir));
  return { cwd, env, run, goIn, go: (...args) => goIn(".", ...args) };
}

function modulo(t, nota) {
  const ambienteGo = ambiente(t);
  const { cwd, go } = ambienteGo;
  go("mod", "init", "example.org/catalogo");
  writeFileSync(join(cwd, "main.go"), esempio(nota) + "\n");
  return ambienteGo;
}

test("Modulo: esecuzione, formattazione e binario autonomo", (t) => {
  const { cwd, go, run } = modulo(t, "Dal modulo al primo eseguibile Go");
  assert.equal(
    realpathSync(go("env", "GOMOD")),
    realpathSync(join(cwd, "go.mod")),
  );
  assert.equal(go("fmt", "./..."), "");
  assert.equal(go("run", "."), "Catalogo pronto");
  go("build", ".");
  assert.equal(
    run(
      join(cwd, process.platform === "win32" ? "catalogo.exe" : "catalogo"),
      [],
    ),
    "Catalogo pronto",
  );
});

test("Minuti: conversione prima e dopo la divisione intera", (t) => {
  const { cwd, go } = modulo(t, "Variabili, costanti e tipi di base in Go");
  assert.equal(go("run", "."), "90 minuti: ore intere=1, ore decimali=1.5");
  const file = join(cwd, "main.go");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace(
      "float64(totale) / minutiPerOra",
      "float64(totale / minutiPerOra)",
    ),
  );
  assert.equal(go("run", "."), "90 minuti: ore intere=1, ore decimali=1.0");
});

test("Prenotazioni: esito, stato tra iterazioni e casi limite della nota", (t) => {
  const nota = "Condizioni, cicli e funzioni in Go";
  const { cwd, go } = modulo(t, nota);
  assert.equal(go("run", "."), esempio(nota, "text"));
  writeFileSync(
    join(cwd, "main_test.go"),
    `package main
import "testing"
func TestLimiti(t *testing.T) {
    for _, c := range []struct { richiesti, rimasti int; ok bool }{{4,0,true},{0,4,false},{-1,4,false},{5,4,false}} {
        n, ok := prenota(4, c.richiesti)
        if n != c.rimasti || ok != c.ok { t.Fatalf("richiesti=%d: %d, %t", c.richiesti, n, ok) }
    }
}
`,
  );
  go("test", "-count=1", ".");
});

function verificaConcorrente(t, nota, prova) {
  const { cwd, go } = modulo(t, nota);
  const flag = process.env.APPUNTI_GO_RACE === "1" ? ["-race"] : [];
  go("vet", "./...");
  assert.equal(go("run", ...flag, "."), esempio(nota, "text"));
  scrivi(cwd, "main_test.go", prova);
  go("test", ...flag, "-count=5", "-timeout=30s", ".");
}

function preparaModuloLease(t) {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const nota = "Recuperare job SQLite con una scadenza in Go";
  const v3 = "Assegnare un job SQLite a un worker in Go";
  const memo = "Rinnovare e recuperare un job SQLite";
  go("mod", "init", "example.org/lease-coda");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "migrazione_lease.go", esempio(nota));
  scrivi(cwd, "004_lease.sql", esempio(nota, "sql"));
  scrivi(cwd, "rinnovo.go", blocchiPromemoria(memo)[0]);
  const sql = blocchiPromemoria(memo, "sql");
  assert.equal(sql.length, 2);
  ["prendi.sql", "avanza.sql"].forEach((nome, i) => scrivi(cwd, nome, sql[i]));
  scrivi(cwd, "worker.go", blocchiPromemoria("Prendere e confermare un job SQLite")[0]);
  scrivi(cwd, "migrazione_presa.go", esempio(v3));
  scrivi(cwd, "003_presa.sql", esempio(v3, "sql"));
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "002_coda.sql", blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql")[3]);
  scrivi(cwd, "lease_test.go", readFileSync(new URL("./fixtures/go-lease-coda/lease_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Lease SQL Go: migrazione v4, rinnovo e recupero dopo la scadenza", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloLease(t);
  go("vet", "./...");
  go("test", "-count=3", "-timeout=45s", ".");
});

function preparaModuloNotifiche(t) {
  const { cwd, go } = preparaModuloLease(t);
  const nota = "Notifiche idempotenti per job ripetuti in Go";
  scrivi(cwd, "casella.go", esempio(nota));
  scrivi(cwd, "notifiche.sql", esempio(nota, "sql"));
  scrivi(cwd, "notifica.go", blocchiPromemoria("Ripetere una notifica senza duplicarla")[0]);
  scrivi(cwd, "notifica_test.go", readFileSync(new URL("./fixtures/go-lease-coda/notifica_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Notifica Go: risposta persa, subentro e casella persistente", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloNotifiche(t);
  go("vet", "./...");
  go("test", "-run", "^TestNotifica", "-count=3", "-timeout=45s", ".");
});

function preparaModuloOutbox(t) {
  const { cwd, go } = preparaModuloNotifiche(t);
  const nota = "Outbox transazionale con Go e SQLite";
  scrivi(cwd, "005_outbox.sql", esempio(nota, "sql"));
  scrivi(cwd, "migrazione_outbox.go", esempio(nota));
  scrivi(cwd, "relay.go", blocchiPromemoria("Inviare le notifiche pendenti con SQLite")[0]);
  scrivi(cwd, "pendenti.sql", blocchiPromemoria("Inviare le notifiche pendenti con SQLite", "sql")[0]);
  scrivi(cwd, "outbox_test.go", readFileSync(new URL("./fixtures/go-lease-coda/outbox_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Outbox Go: rollback di pagina e notifica, ripresa del relay e deposito idempotente", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloOutbox(t);
  go("vet", "./...");
  go("test", "-run", "^TestOutbox", "-count=3", "-timeout=45s", ".");
});

function preparaModuloQuarantena(t) {
  const { cwd, go } = preparaModuloOutbox(t);
  const nota = "Quarantena delle notifiche in una outbox SQLite in Go";
  const memo = "Isolare e riesaminare una notifica SQLite";
  scrivi(cwd, "006_quarantena.sql", esempio(nota, "sql"));
  scrivi(cwd, "migrazione_quarantena.go", esempio(nota));
  scrivi(cwd, "relay_v6.go", blocchiPromemoria(memo)[0]);
  const sql = blocchiPromemoria(memo, "sql");
  assert.equal(sql.length, 2);
  ["isolate.sql", "riapri.sql"].forEach((nome, i) => scrivi(cwd, nome, sql[i]));
  scrivi(cwd, "quarantena_test.go", readFileSync(new URL("./fixtures/go-lease-coda/quarantena_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Quarantena Go: classificazione degli errori, prosecuzione e riapertura mirata", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloQuarantena(t);
  go("vet", "./...");
  go("test", "-run", "^TestQuarantena", "-count=3", "-timeout=45s", ".");
});

function preparaModuloRetryOutbox(t) {
  const { cwd, go } = preparaModuloQuarantena(t);
  const nota = "Pianificare i retry di una outbox SQLite in Go";
  const memo = "Rinviare una notifica senza bloccare la coda";
  scrivi(cwd, "007_retry.sql", esempio(nota, "sql"));
  scrivi(cwd, "migrazione_retry.go", esempio(nota));
  scrivi(cwd, "retry_after.go", blocchiPromemoria("Rispettare Retry-After in una GET")[0]);
  scrivi(cwd, "relay_v7.go", blocchiPromemoria(memo)[0]);
  const sql = blocchiPromemoria(memo, "sql");
  assert.equal(sql.length, 2);
  ["prossima.sql", "riattiva.sql"].forEach((nome, i) => scrivi(cwd, nome, sql[i]));
  scrivi(cwd, "retry_test.go", readFileSync(new URL("./fixtures/go-lease-coda/retry_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Retry outbox Go: scadenze persistenti, pausa condivisa e budget", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloRetryOutbox(t);
  go("vet", "./...");
  go("test", "-run", "^TestRetryOutbox", "-count=3", "-timeout=45s", ".");
});

function preparaModuloMonitoraggio(t) {
  const { cwd, go } = preparaModuloRetryOutbox(t);
  const nota = "Monitorare una outbox SQLite in Go";
  const memo = "Diagnosticare una outbox SQLite";
  scrivi(cwd, "008_monitoraggio.sql", esempio(nota, "sql"));
  scrivi(cwd, "migrazione_monitoraggio.go", esempio(nota));
  scrivi(cwd, "campione_outbox.sql", blocchiPromemoria(memo, "sql")[0]);
  scrivi(cwd, "campione.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "campione_test.go", readFileSync(new URL("./fixtures/go-lease-coda/campione_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Monitoraggio outbox Go: età, pause e mancato avanzamento su campioni reali", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloMonitoraggio(t);
  go("vet", "./...");
  go("test", "-run", "^TestMonitoraggio", "-count=3", "-timeout=45s", ".");
});

function preparaModuloArchivio(t) {
  const { cwd, go } = preparaModuloMonitoraggio(t);
  const nota = "Archiviare le consegne di una outbox SQLite in Go";
  const memo = "Archiviare le notifiche consegnate a lotti";
  scrivi(cwd, "009_archivio.sql", esempio(nota, "sql"));
  scrivi(cwd, "migrazione_archivio.go", esempio(nota));
  scrivi(cwd, "lotto.go", blocchiPromemoria(memo)[0]);
  const sql = blocchiPromemoria(memo, "sql");
  assert.equal(sql.length, 3);
  ["anteprima.sql", "totali.sql", "cerca.sql"].forEach((nome, i) => scrivi(cwd, nome, sql[i]));
  const campione = blocchiPromemoria("Diagnosticare una outbox SQLite", "sql")[0];
  assert.equal(campione.match(/^    FROM outbox$/gm)?.length, 1);
  scrivi(cwd, "campione_outbox.sql", campione.replace(/^    FROM outbox$/m, "    FROM outbox_per_monitoraggio"));
  scrivi(cwd, "archivio_test.go", readFileSync(new URL("./fixtures/go-lease-coda/archivio_test.go", import.meta.url), "utf8"));
  return { cwd, go };
}

test("Archivio outbox Go: lotti atomici, identità e monitoraggio invariato", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { go } = preparaModuloArchivio(t);
  go("vet", "./...");
  go("test", "-run", "^TestArchivio", "-count=3", "-timeout=45s", ".");
});

test("Ripristino outbox Go: rapporto su due copie e replay idempotente isolato", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = preparaModuloArchivio(t);
  const memo = "Confrontare outbox e casella su copie SQLite";
  scrivi(cwd, "main.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "confronta_ripristino.sql", blocchiPromemoria(memo, "sql")[0]);
  scrivi(cwd, "snapshot.go", blocchiPromemoria("Provare il ripristino di un catalogo SQLite")[0]);
  scrivi(cwd, "ripristino_test.go", readFileSync(new URL("./fixtures/go-lease-coda/ripristino_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("build", "-o", process.platform === "win32" ? "confronto.exe" : "confronto", ".");
  go("test", "-run", "^TestRiconcilia", "-count=3", "-timeout=60s", ".");
});

test("Presa SQL Go: migrazione v3, worker concorrenti e checkpoint protetto", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const nota = "Assegnare un job SQLite a un worker in Go";
  const memo = "Prendere e confermare un job SQLite";
  go("mod", "init", "example.org/presa-coda");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "migrazione_presa.go", esempio(nota));
  scrivi(cwd, "003_presa.sql", esempio(nota, "sql"));
  scrivi(cwd, "worker.go", blocchiPromemoria(memo)[0]);
  const sql = blocchiPromemoria(memo, "sql");
  assert.equal(sql.length, 3);
  ["prendi.sql", "avanza.sql", "verifica.sql"].forEach((nome, i) => scrivi(cwd, nome, sql[i]));
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "002_coda.sql", blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql")[3]);
  scrivi(cwd, "worker_test.go", readFileSync(new URL("./fixtures/go-presa-coda/worker_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-count=3", "-timeout=45s", ".");
});

test("Cursore SQL Go: coda a pagine, pareggi e snapshot con scrittore WAL", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const memo = "Leggere una pagina della coda SQLite";
  go("mod", "init", "example.org/cursore-coda");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "pagina.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "visita.go", esempio("Paginare una coda SQLite in Go"));
  const pagine = blocchiPromemoria(memo, "sql");
  assert.equal(pagine.length, 2);
  ["prima.sql", "dopo.sql"].forEach((nome, i) => scrivi(cwd, nome, pagine[i]));
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "002_coda.sql", blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql")[3]);
  scrivi(cwd, "pagina_test.go", readFileSync(new URL("./fixtures/go-cursore-coda/pagina_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-count=3", "-timeout=30s", ".");
});

test("Benchmark coda Go: SELECT complete, piano libero e controllo senza indice", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const nota = "Misurare una query SQLite in Go";
  const memo = "Confrontare i tempi della coda SQLite";
  const migrazione = blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql");
  go("mod", "init", "example.org/misura-coda");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "supporto_test.go", esempio(nota));
  scrivi(cwd, "dati.sql", esempio(nota, "sql"));
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "002_coda.sql", migrazione[3]);
  const piani = blocchiPromemoria("Ispezionare il piano della coda SQLite", "sql");
  assert.equal(piani.length, 2);
  ["coda.sql", "controllo.sql"].forEach((nome, i) => {
    assert.match(piani[i], /^EXPLAIN QUERY PLAN\n/);
    scrivi(cwd, nome, piani[i].slice("EXPLAIN QUERY PLAN\n".length));
  });
  scrivi(cwd, "coda_test.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "fixture_test.go", readFileSync(new URL("./fixtures/go-benchmark-coda/fixture_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-run", "^TestCatalogoBenchmark$", "-count=1", ".");
  const [verifica, misura] = blocchiPromemoria(memo, "sh").map(s => comandoGo(s.replaceAll("'", "")));
  go(...verifica);
  const output = go(...misura);
  t.diagnostic(go("version"));
  for (const nome of ["libero", "senza_indice"]) {
    const righe = output.split("\n").filter(s => s.startsWith("BenchmarkCoda/" + nome + "-") || s.startsWith("BenchmarkCoda/" + nome + "\t"));
    assert.equal(righe.length, 5, output);
    const tempi = righe.map(s => {
      assert.equal(Number(s.match(/([\d.]+)\s+righe\/op/)?.[1]), 100, s);
      assert.match(s, /\d+\s+B\/op\s+\d+\s+allocs\/op/);
      const ns = Number(s.match(/([\d.]+)\s+ns\/op/)?.[1]);
      assert.ok(ns > 0, s);
      return ns;
    }).sort((a, b) => a - b);
    t.diagnostic(nome + ": " + tempi.join(", ") + " ns/op; mediana " + tempi[2]);
  }
});

test("Piano Go: indice della coda SQLite, ordinamento e CLI diagnostica", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const memo = "Ispezionare il piano della coda SQLite";
  const migrazione = blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql");
  go("mod", "init", "example.org/piano");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "main.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "002_coda.sql", migrazione[3]);
  scrivi(cwd, "coda.sql", migrazione[4]);
  const piani = blocchiPromemoria(memo, "sql");
  assert.equal(piani.length, 2);
  ["libero.sql", "controllo.sql"].forEach((nome, i) => scrivi(cwd, nome, piani[i]));
  scrivi(cwd, "soglia.sql", esempio("Leggere il piano di una query SQLite in Go", "sql"));
  scrivi(cwd, "piano_test.go", readFileSync(new URL("./fixtures/go-piano/piano_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("build", "-o", "piano" + go("env", "GOEXE"), ".");
  go("test", "-count=3", "-timeout=30s", ".");
});

test("Contesa Go: lock SQLite, snapshot WAL, commit e scadenza nel pool", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const memo = "Riprovare una transazione SQLite occupata";
  go("mod", "init", "example.org/contesa");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "priorita.go", esempio("Contesa e timeout di SQLite in Go"));
  scrivi(cwd, "contesa.go", blocchiPromemoria(memo)[0]);
  scrivi(cwd, "dsn.txt", blocchiPromemoria(memo, "text")[0]);
  scrivi(cwd, "retry.go", blocchiPromemoria("Riprovare una lettura con backoff")[0]);
  scrivi(cwd, "schema.sql", blocchiPromemoria("Salvare pagina e checkpoint in SQLite", "sql")[0]);
  scrivi(cwd, "priorita.sql", blocchiPromemoria("Migrare un catalogo SQLite dalla v1 alla v2", "sql")[3]);
  scrivi(cwd, "contesa_test.go", readFileSync(new URL("./fixtures/go-contesa/contesa_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-count=3", "-timeout=30s", ".");
});

test("Migrazioni Go: adozione v1, upgrade SQLite, ripresa e rollback del DDL", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const ricetta = "Migrare un catalogo SQLite dalla v1 alla v2";
  const checkpoint = "Salvare pagina e checkpoint in SQLite";
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  go("mod", "init", "example.org/migrazioni");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "avvio.go", esempio("Migrazioni dello schema SQLite in Go"));
  scrivi(cwd, "migrazione.go", blocchiPromemoria(ricetta)[0]);
  const script = blocchiPromemoria(ricetta, "sql");
  const nomi = ["versione.sql", "ispeziona.sql", "adotta.sql", "002_coda.sql", "coda.sql"];
  assert.equal(script.length, nomi.length);
  nomi.forEach((nome, i) => scrivi(cwd, nome, script[i]));
  scrivi(cwd, "schema_v1.sql", blocchiPromemoria(checkpoint, "sql")[0]);
  scrivi(cwd, "checkpoint.go", blocchiPromemoria(checkpoint)[0]);
  scrivi(cwd, "pagine.go", blocchiPromemoria("Leggere un catalogo pagina per pagina")[0]);
  scrivi(cwd, "import.go", esempio("Riprendere un import paginato in Go"));
  scrivi(cwd, "migrazione_test.go", readFileSync(new URL("./fixtures/go-migrazioni/migrazione_test.go", import.meta.url), "utf8"));
  const backup = "Provare il ripristino di un catalogo SQLite";
  const [snapshot] = blocchiPromemoria(backup);
  scrivi(cwd, "backup.go", snapshot);
  const controlli = blocchiPromemoria(backup, "sql");
  assert.equal(controlli.length, 3);
  ["integrita.sql", "versione_backup.sql", "stato_backup.sql"].forEach((nome, i) => scrivi(cwd, nome, controlli[i]));
  scrivi(cwd, "backup_test.go", readFileSync(new URL("./fixtures/go-migrazioni/backup_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-count=3", "-timeout=30s", ".");
});

test("Checkpoint Go: rollback di pagina, riapertura dello stesso file e stato finale", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver SQLite",
}, (t) => {
  const nota = "Riprendere un import paginato in Go";
  const ricetta = "Salvare pagina e checkpoint in SQLite";
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  go("mod", "init", "example.org/checkpoint");
  go(...comandoGo(blocchiDiCodice("Pool SQL e transazioni in Go", "sh")[0]));
  scrivi(cwd, "import.go", esempio(nota));
  scrivi(cwd, "checkpoint.go", blocchiPromemoria(ricetta)[0]);
  scrivi(cwd, "pagine.go", blocchiPromemoria("Leggere un catalogo pagina per pagina")[0]);
  const [schema, controllo] = blocchiPromemoria(ricetta, "sql");
  scrivi(cwd, "schema.sql", schema);
  scrivi(cwd, "controllo.sql", controllo);
  scrivi(cwd, "checkpoint_test.go", readFileSync(new URL("./fixtures/go-checkpoint/checkpoint_test.go", import.meta.url), "utf8"));
  go("vet", "./...");
  go("test", "-count=3", "-timeout=30s", ".");
});

test("Paginazione Go: cursori opachi, pagine vuote, limiti ed effetti parziali", (t) => {
  const nota = "Paginazione a cursore nei client Go";
  const { cwd, go } = modulo(t, nota);
  const [pagine] = blocchiPromemoria("Leggere un catalogo pagina per pagina");
  scrivi(cwd, "pagine.go", pagine);
  scrivi(cwd, "pagine_test.go", String.raw`package main
import ("bytes"; "context"; "encoding/json"; "errors"; "fmt"; "io"; "net/http"; "slices"; "strings"; "testing"; "time")

type finto func(*http.Request)(*http.Response,error)
func(f finto) RoundTrip(r *http.Request)(*http.Response,error){return f(r)}
type body struct{io.Reader; chiuso bool}
func(b *body) Close()error{b.chiuso=true;return nil}
func doc(ids []string, token string)string{
    v:=map[string]any{"ids":ids};if token!=""{v["next_page_token"]=token}
    dati,err:=json.Marshal(v);if err!=nil{panic(err)};return string(dati)
}
const endpoint="https://example.test/schede?tema=go&tag=a&tag=b"
func TestVisita(t *testing.T){
    token:=[]string{"","p+1/=","p2"};var corpi []*body;var contesto context.Context
    risposte:=[]string{doc([]string{"A","B"},token[1]),doc([]string{},token[2]),doc([]string{"C"},"")}
    client:=&http.Client{Transport:finto(func(r *http.Request)(*http.Response,error){
        n:=len(corpi);if n>=len(token){t.Fatal("pagina in più")}
        if n>0 && !corpi[n-1].chiuso{t.Fatal("body precedente ancora aperto")}
        if n==0{contesto=r.Context();if _,ok:=contesto.Deadline();!ok{t.Fatal("deadline mancante")}}
        q:=r.URL.Query()
        if r.Method!="GET" || r.URL.Path!="/schede" || r.Context()!=contesto || q.Get("tema")!="go" || !slices.Equal(q["tag"],[]string{"a","b"}) || q.Has("page_token")!=(n>0) || q.Get("page_token")!=token[n]{t.Fatal(n,r.URL)}
        b:=&body{Reader:strings.NewReader(risposte[n])};corpi=append(corpi,b)
        return &http.Response{StatusCode:200,Body:b},nil
    })}
    var out bytes.Buffer
    if err:=stampaCatalogo(context.Background(),client,endpoint,&out);err!=nil{t.Fatal(err)}
    if len(corpi)!=3 || !corpi[2].chiuso || out.String()!=OUTPUT_NOTA {t.Fatal(out.String(),len(corpi))}
}
func TestArresto(t *testing.T){
    for _,c:=range []struct{nome string; token []string; limite, richieste,consegne int; fallisce bool}{
        {"fine al limite",[]string{"A",""},2,2,2,false},{"ciclo",[]string{"A","B","A"},9,3,2,true},
        {"tetto",[]string{"A","B","C"},2,2,2,true},{"zero",nil,0,0,0,true},
    }{t.Run(c.nome,func(t *testing.T){
        n,v:=0,0
        client:=&http.Client{Transport:finto(func(*http.Request)(*http.Response,error){
            if n>=len(c.token){t.Fatal("GET inattesa")};s:=doc([]string{"id"},c.token[n]);n++
            return &http.Response{StatusCode:200,Body:io.NopCloser(strings.NewReader(s))},nil
        })}
        err:=visitaCatalogo(context.Background(),client,endpoint,c.limite,func([]string)error{v++;return nil})
        if (err!=nil)!=c.fallisce || n!=c.richieste || v!=c.consegne{t.Fatal(err,n,v)}
    })}
}
func TestErroreDopoPrimaPagina(t *testing.T){
    n:=0;var consegnati []string;var corpi []*body
    client:=&http.Client{Transport:finto(func(*http.Request)(*http.Response,error){
        n++;stato,dati:=200,doc([]string{"A","B"},"p2")
        if n==2{stato,dati=503,"non disponibile"};if n>2{t.Fatal("retry non richiesto")}
        b:=&body{Reader:strings.NewReader(dati)};corpi=append(corpi,b);return &http.Response{StatusCode:stato,Body:b},nil
    })}
    err:=visitaCatalogo(context.Background(),client,endpoint,4,func(ids []string)error{consegnati=append(consegnati,ids...);return nil})
    if err==nil || !strings.Contains(err.Error(),"503") || n!=2 || !slices.Equal(consegnati,[]string{"A","B"}) || !corpi[0].chiuso || !corpi[1].chiuso{t.Fatal(err,n,consegnati)}
}
func TestTokenFinale(t *testing.T){
    for _,token:=range []string{"null","\"\""}{
        n:=0;client:=&http.Client{Transport:finto(func(*http.Request)(*http.Response,error){
            n++;dati:="{\"ids\":[],\"next_page_token\":"+token+"}";return &http.Response{StatusCode:200,Body:io.NopCloser(strings.NewReader(dati))},nil
        })}
        err:=visitaCatalogo(context.Background(),client,endpoint,1,func([]string)error{return nil})
        if err!=nil || n!=1{t.Fatal(token,err,n)}
    }
}
func TestPaginaInvalida(t *testing.T){
    for _,c:=range []struct{stato int; dati string}{
        {429,doc([]string{},"")},{200,"{}"},{200,doc(nil,"")},{200,"{"},{200,doc([]string{},"")+" {}"},
        {200,strings.Repeat(" ",1<<20)+doc([]string{},"")},
    }{
        b:=&body{Reader:strings.NewReader(c.dati)};client:=&http.Client{Transport:finto(func(*http.Request)(*http.Response,error){
            return &http.Response{StatusCode:c.stato,Body:b},nil
        })}
        err:=visitaCatalogo(context.Background(),client,endpoint,1,func([]string)error{t.Fatal("dati invalidi consegnati");return nil})
        if err==nil || !b.chiuso {t.Fatal(c.stato,err,b.chiuso)}
    }
}
func TestErroreConsumatoreEContesto(t *testing.T){
    sentinella:=errors.New("destinazione chiusa")
    for _,annulla:=range []bool{false,true}{
        ctx,stop:=context.WithTimeout(context.Background(),time.Minute)
        n:=0;client:=&http.Client{Transport:finto(func(*http.Request)(*http.Response,error){
            n++;return &http.Response{StatusCode:200,Body:io.NopCloser(strings.NewReader(doc([]string{"A"},fmt.Sprint(n))))},nil
        })}
        err:=visitaCatalogo(ctx,client,endpoint,3,func([]string)error{if annulla{stop();return nil};return sentinella})
        stop();atteso:=sentinella;if annulla{atteso=context.Canceled}
        if !errors.Is(err,atteso) || n!=1{t.Fatal(err,n)}
    }
}
`.replace("OUTPUT_NOTA", JSON.stringify(esempio(nota, "text") + "\n")));
  go("vet", "./...");
  go("test", "-count=3", ".");
});

test("Rate limiting Go: burst condiviso, attesa, annullamento e retry HTTP", {
  skip: process.env.APPUNTI_GO_RATE !== "1" && "abilitare APPUNTI_GO_RATE=1 per x/time",
}, (t) => {
  const nota = "Rate limiting lato client in Go";
  const ricetta = "Limitare la frequenza delle richieste HTTP";
  const { cwd, go } = ambiente(t, { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  go("mod", "init", "example.org/catalogo");
  const [installa] = blocchiPromemoria(ricetta, "sh");
  go(...comandoGo(installa));
  scrivi(cwd, "main.go", esempio(nota));
  const [trasporto] = blocchiPromemoria(ricetta);
  const [retry] = blocchiPromemoria("Rispettare Retry-After in una GET");
  scrivi(cwd, "quota.go", trasporto);
  scrivi(cwd, "retry_after.go", retry);
  const [pagine] = blocchiPromemoria("Leggere un catalogo pagina per pagina");
  scrivi(cwd, "pagine.go", pagine);
  scrivi(cwd, "quota_test.go", `package main
import ("context"; "errors"; "io"; "net/http"; "slices"; "strings"; "testing"; "testing/synctest"; "time")

type baseFinta func(*http.Request)(*http.Response,error)
func (f baseFinta) RoundTrip(req *http.Request)(*http.Response,error){return f(req)}
func risposta(stato int)*http.Response{return &http.Response{StatusCode:stato,Header:make(http.Header),Body:io.NopCloser(strings.NewReader("catalogo"))}}
const sito="https://example.test/catalogo"

func TestQuotaCondivisa(t *testing.T){synctest.Test(t,func(t *testing.T){
    inizio:=time.Now();avvii:=make(chan time.Duration,4);finiti:=make(chan error,4)
    client:=nuovoClientCatalogo(baseFinta(func(*http.Request)(*http.Response,error){
        avvii<-time.Since(inizio);return risposta(200),nil
    }))
    for range 4 {go func(){r,err:=client.Get(sito);if err==nil{r.Body.Close()};finiti<-err}()}
    for range 4 {if err:=<-finiti;err!=nil{t.Fatal(err)}}
    var tempi []time.Duration;for range 4{tempi=append(tempi,<-avvii)};slices.Sort(tempi)
    if !slices.Equal(tempi,[]time.Duration{0,0,500*time.Millisecond,time.Second}){t.Fatal(tempi)}
})}

type corpoTracciato struct{io.Reader; chiuso bool}
func(c *corpoTracciato)Close()error{c.chiuso=true;return nil}

func TestRichiestaNonInoltrata(t *testing.T){
    for _,annulla:=range []bool{false,true}{synctest.Test(t,func(t *testing.T){
        n:=0;client:=nuovoClientCatalogo(baseFinta(func(*http.Request)(*http.Response,error){n++;return risposta(200),nil}))
        for range 2{r,err:=client.Get(sito);if err!=nil{t.Fatal(err)};r.Body.Close()}
        budget:=100*time.Millisecond;if annulla{budget=time.Minute}
        ctx,stop:=context.WithTimeout(context.Background(),budget);defer stop()
        if annulla{timer:=time.AfterFunc(50*time.Millisecond,stop);defer timer.Stop()}
        body:=&corpoTracciato{Reader:strings.NewReader("dati")}
        req,err:=http.NewRequestWithContext(ctx,"POST",sito,body);if err!=nil{t.Fatal(err)}
        inizio:=time.Now();r,err:=client.Do(req)
        if err==nil || r!=nil || n!=2 || !body.chiuso{t.Fatal(r,err,n,body.chiuso)}
        if annulla{if !errors.Is(err,context.Canceled) || time.Since(inizio)!=50*time.Millisecond{t.Fatal(err)}}else if ctx.Err()!=nil || time.Since(inizio)!=0{t.Fatal(ctx.Err(),time.Since(inizio))}
        r,err=client.Get(sito);if err!=nil{t.Fatal(err)};r.Body.Close()
        if n!=3 || time.Since(inizio)!=500*time.Millisecond{t.Fatal("permesso successivo",n,time.Since(inizio))}
    })}
}

func TestQuotaSulRetry(t *testing.T){synctest.Test(t,func(t *testing.T){
    inizio:=time.Now();var avvii []time.Duration
    client:=nuovoClientCatalogo(baseFinta(func(*http.Request)(*http.Response,error){
        avvii=append(avvii,time.Since(inizio))
        if len(avvii)==2{r:=risposta(429);r.Header.Set("Retry-After","0");return r,nil};return risposta(200),nil
    }))
    r,err:=client.Get(sito);if err!=nil{t.Fatal(err)};r.Body.Close()
    ctx,stop:=context.WithTimeout(context.Background(),2*time.Second);defer stop()
    r,err=getConRetry(ctx,client,sito);if err!=nil{t.Fatal(err)};defer r.Body.Close()
    if r.StatusCode!=200 || !slices.Equal(avvii,[]time.Duration{0,0,500*time.Millisecond}){t.Fatal(r.StatusCode,avvii)}
})}

func TestPagineConQuota(t *testing.T){
    for _,budget:=range []time.Duration{2*time.Second,400*time.Millisecond}{synctest.Test(t,func(t *testing.T){
        inizio:=time.Now();var avvii []time.Duration
        client:=nuovoClientCatalogo(baseFinta(func(req *http.Request)(*http.Response,error){
            avvii=append(avvii,time.Since(inizio));token:=req.URL.Query().Get("page_token")
            prossimi:=map[string]string{"":"a","a":"b","b":""};next,ok:=prossimi[token];if !ok{t.Fatal(token)}
            r:=risposta(200);r.Body=io.NopCloser(strings.NewReader("{\\"ids\\":[],\\"next_page_token\\":\\""+next+"\\"}"));return r,nil
        }))
        ctx,stop:=context.WithTimeout(context.Background(),budget);defer stop()
        n:=0;err:=visitaCatalogo(ctx,client,sito,4,func([]string)error{n++;return nil})
        if budget<500*time.Millisecond{if err==nil || ctx.Err()!=nil || n!=2 || !slices.Equal(avvii,[]time.Duration{0,0}){t.Fatal(err,n,avvii)}}else if err!=nil || n!=3 || !slices.Equal(avvii,[]time.Duration{0,0,500*time.Millisecond}){t.Fatal(err,n,avvii)}
    })}
}
`);
  go("mod", "verify");
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=10", "-timeout=15s", ".");
});

test("Jitter Go: esempi copiabili, estremi e scadenza con Retry-After", (t) => {
  const nota = "Jitter nei retry in Go";
  const { cwd, go } = modulo(t, nota);
  const frammenti = blocchiPromemoria("Distribuire i tentativi con jitter");
  assert.equal(frammenti.length, 3);
  const [timer, helper, decisione] = frammenti;
  const [retry] = blocchiPromemoria("Riprovare una lettura con backoff");
  const [get] = blocchiPromemoria("Rispettare Retry-After in una GET");
  function integra(codice, prima, dopo) {
    assert.equal(codice.split(prima).length, 2, prima);
    return codice.replace(prima, dopo).replace("import (", 'import (\n"math/rand/v2"');
  }
  scrivi(cwd, "jitter.go", helper);
  scrivi(cwd, "retry.go", integra(retry, "timer := time.NewTimer(pausa)", timer));
  scrivi(cwd, "client.go", integra(get,
    "pausa, ok := pausaRetry(resp.Header, time.Now(), scadenza, 250*time.Millisecond)", decisione));
  scrivi(cwd, "jitter_test.go", `package main
import ("context"; "errors"; "io"; "math"; "net/http"; "strings"; "testing"; "testing/synctest"; "time")

func TestEstremi(t *testing.T) {
    secondo:=time.Second
    for _,c:=range []struct{minimo,finestra,residuo,limite time.Duration}{
        {0,500,5000,500},{2*secondo,500*time.Millisecond,4*secondo,500*time.Millisecond},
        {2*secondo,500*time.Millisecond,2100*time.Millisecond,100*time.Millisecond},
        {math.MaxInt64-1,math.MaxInt64,math.MaxInt64,1},
    }{
        for _,ultimo:=range []bool{false,true} {
            extra:=time.Duration(0);if ultimo{extra=c.limite-1}
            d,ok:=pausaConJitter(c.minimo,c.finestra,c.residuo,func(n time.Duration)time.Duration{
                if n!=c.limite{t.Fatalf("limite %s, atteso %s",n,c.limite)};return extra
            })
            if !ok || d!=c.minimo+extra || d>=c.residuo {t.Fatal(c,ultimo,d,ok)}
        }
    }
    for _,c:=range [][3]time.Duration{{-1,2,3},{2,0,3},{2,-1,3},{3,2,3},{4,2,3},{0,1,-1}}{
        _,ok:=pausaConJitter(c[0],c[1],c[2],func(time.Duration)time.Duration{t.Fatal("estrazione inattesa");return 0})
        if ok{t.Fatal(c)}
    }
    for _,f:=range []func(time.Duration)time.Duration{nil,func(time.Duration)time.Duration{return -1},func(n time.Duration)time.Duration{return n}}{
        if _,ok:=pausaConJitter(2,1,3,f);ok{t.Fatal("accettato estrattore non valido")}
    }
}

func TestTimerLocale(t *testing.T){synctest.Test(t,func(t *testing.T){
    occupato:=errors.New("occupato");n:=0;ultimo:=time.Now()
    finestre:=[]time.Duration{100*time.Millisecond,200*time.Millisecond,250*time.Millisecond}
    _,err:=riprova(context.Background(),Politica{4,finestre[0],finestre[2]},func(context.Context)(int,error){
        if n>0 {if attesa:=time.Since(ultimo);attesa<0 || attesa>=finestre[n-1]{t.Fatal(n,attesa)}}
        ultimo=time.Now();n++;return 0,occupato
    },func(error)bool{return true})
    if n!=4 || err!=occupato || time.Since(ultimo)!=0{t.Fatal(n,err)}
})}

type roundTripJitter func(*http.Request)(*http.Response,error)
func(f roundTripJitter) RoundTrip(req *http.Request)(*http.Response,error){return f(req)}

func TestClient(t *testing.T) {
    for _,c:=range []struct{nome,header string; budget time.Duration; stop bool; chiamate int; min,max time.Duration}{
        {"finestra piena","2",4*time.Second,false,2,2*time.Second,2500*time.Millisecond},
        {"finestra ristretta","2",2100*time.Millisecond,false,2,2*time.Second,2100*time.Millisecond},
        {"nessun margine","2",2*time.Second,false,1,0,0},{"invalido","2s",3*time.Second,false,1,0,0},
        {"cancellato","2",3*time.Second,true,1,0,0},
    }{t.Run(c.nome,func(t *testing.T){synctest.Test(t,func(t *testing.T){
        ctx,stop:=context.WithTimeout(context.Background(),c.budget);defer stop()
        if c.stop {timer:=time.AfterFunc(time.Second,stop);defer timer.Stop()}
        n:=0;inizio:=time.Now()
        client:=&http.Client{Transport:roundTripJitter(func(*http.Request)(*http.Response,error){
            n++;status:=503
            if n==2{status=200;d:=time.Since(inizio);if d<c.min || d>=c.max{t.Fatalf("seconda GET a %s",d)}}
            return &http.Response{StatusCode:status,Header:http.Header{"Retry-After":{c.header}},Body:io.NopCloser(strings.NewReader("catalogo"))},nil
        })}
        resp,err:=getConRetry(ctx,client,"https://example.test/catalogo")
        if n!=c.chiamate{t.Fatal(n,c.chiamate)}
        if c.stop {if resp!=nil || !errors.Is(err,context.Canceled) || time.Since(inizio)!=time.Second{t.Fatal(resp,err)};return}
        if err!=nil{t.Fatal(err)};defer resp.Body.Close()
        if (n==1 && (resp.StatusCode!=503 || time.Since(inizio)!=0)) || (n==2 && resp.StatusCode!=200){t.Fatal(n,resp.StatusCode)}
    })})}
}
`);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=10", "-timeout=15s", ".");
});

test("Retry-After Go: secondi, date, budget, body e stop durante la pausa", (t) => {
  const nota = "Retry-After nei client HTTP in Go";
  const { cwd, go } = modulo(t, nota);
  const blocchi = blocchiPromemoria("Rispettare Retry-After in una GET");
  assert.equal(blocchi.length, 1);
  scrivi(cwd, "retry_after.go", blocchi[0]);
  scrivi(cwd, "retry_after_test.go", `package main
import ("context"; "errors"; "io"; "net/http"; "strings"; "testing"; "testing/synctest"; "time")

func TestPause(t *testing.T) {
    ora:=time.Date(2026,12,1,12,0,0,0,time.UTC)
    for _,c:=range []struct{v []string; want time.Duration; ok bool}{
        {[]string{" 002 "},2*time.Second,true},{[]string{"0"},250*time.Millisecond,true},
        {[]string{"Tue, 01 Dec 2026 12:00:02 GMT"},2*time.Second,true},
        {[]string{"Tue, 01 Dec 2026 11:59:59 GMT"},250*time.Millisecond,true},
        {[]string{"3"},0,false},{[]string{"4"},0,false},{[]string{"18446744073709551616"},0,false},
        {[]string{"9223372037"},0,false},{[]string{"1","2"},0,false},{nil,0,false},
        {[]string{""},0,false},{[]string{"+1"},0,false},{[]string{"-1"},0,false},
        {[]string{"0.5"},0,false},{[]string{"2s"},0,false},{[]string{"1, 2"},0,false},
    } {
        d,ok:=pausaRetry(http.Header{"Retry-After":c.v},ora,ora.Add(3*time.Second),250*time.Millisecond)
        if ok!=c.ok || d!=c.want {t.Errorf("%q: pausa=%v, ok=%t",c.v,d,ok)}
    }
}

type trasporto func(*http.Request)(*http.Response,error)
func (f trasporto) RoundTrip(r *http.Request)(*http.Response,error){return f(r)}
type corpo struct{io.Reader; chiuso bool}
func(c *corpo) Close()error{c.chiuso=true;return nil}

func TestRichieste(t *testing.T){
    for _,c:=range []struct{nome string; status int; header string; budget,attesa time.Duration; chiamate int; finale int}{
        {"429 in secondi",429,"2",3*time.Second,2*time.Second,2,200},
        {"503 con data",503,"data",3*time.Second,time.Second,2,503},
        {"budget insufficiente",429,"10",3*time.Second,0,1,429},
        {"deadline assente",503,"1",0,0,1,503},{"campo assente",503,"",3*time.Second,0,1,503},
        {"altro stato",404,"1",3*time.Second,0,1,404},
    } {t.Run(c.nome,func(t *testing.T){synctest.Test(t,func(t *testing.T){
        ctx:=context.Background();if c.budget>0{var stop context.CancelFunc;ctx,stop=context.WithTimeout(ctx,c.budget);defer stop()}
        inizio:=time.Now();var corpi []*corpo
        client:=&http.Client{Transport:trasporto(func(req *http.Request)(*http.Response,error){
            if req.Method!="GET" || req.URL.Path!="/catalogo" || req.Context()!=ctx {t.Fatal("richiesta modificata")}
            if len(corpi)>=c.chiamate {t.Fatal("richiesta in più")}
            status:=c.status; h:=make(http.Header)
            if c.header=="data"{h.Set("Retry-After",inizio.Add(time.Second).UTC().Format(http.TimeFormat))}else if c.header!=""{h.Set("Retry-After",c.header)}
            if len(corpi)==1{if !corpi[0].chiuso {t.Fatal("primo body ancora aperto")};status=c.finale}
            b:=&corpo{Reader:strings.NewReader("catalogo")};corpi=append(corpi,b)
            return &http.Response{StatusCode:status,Header:h,Body:b},nil
        })}
        resp,err:=getConRetry(ctx,client,"https://example.test/catalogo")
        if err!=nil{t.Fatal(err)}
        defer resp.Body.Close()
        if resp.StatusCode!=c.finale || len(corpi)!=c.chiamate || time.Since(inizio)!=c.attesa {t.Fatal(resp.StatusCode,len(corpi),time.Since(inizio))}
        if ultimo:=corpi[len(corpi)-1];ultimo.chiuso || resp.Body!=ultimo{t.Fatal("perso il body finale")}
        if b,err:=io.ReadAll(resp.Body);err!=nil || string(b)!="catalogo"{t.Fatal(string(b),err)}
    })})}
}

func TestStop(t *testing.T){synctest.Test(t,func(t *testing.T){
    padre,stop:=context.WithTimeout(context.Background(),time.Minute);defer stop()
    ctx,annulla:=context.WithCancelCause(padre);defer annulla(nil)
    b:=&corpo{Reader:strings.NewReader("")};n:=0
    client:=&http.Client{Transport:trasporto(func(*http.Request)(*http.Response,error){
        n++;return &http.Response{StatusCode:429,Header:http.Header{"Retry-After":{"10"}},Body:b},nil
    })}
    fine:=make(chan error,1)
    go func(){_,err:=getConRetry(ctx,client,"https://example.test");fine<-err}()
    synctest.Wait()
    if !b.chiuso || n!=1 {t.Fatal("prima risposta non rilasciata prima della pausa")}
    causa:=errors.New("lettura annullata");annulla(causa);synctest.Wait()
    select{case err:=<-fine:if !errors.Is(err,causa) || n!=1{t.Fatal(err,n)};default:t.Fatal("ancora in attesa")}
})}
`);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=10", "-timeout=15s", ".");
});

test("Retry Go: sequenza con tetto, classificazione, budget e cancellazione", (t) => {
  const nota = "Retry con backoff e cancellazione in Go";
  const { cwd, go } = modulo(t, nota);
  const ricette = blocchiPromemoria("Riprovare una lettura con backoff");
  assert.equal(ricette.length, 2);
  scrivi(cwd, "retry.go", ricette[0]);
  scrivi(cwd, "retry_test.go", ricette[1]);
  scrivi(cwd, "limiti_test.go", `package main
import ("context"; "errors"; "fmt"; "testing"; "testing/synctest"; "time")

func TestClassifica(t *testing.T) {
    synctest.Test(t,func(t *testing.T){
        p:=Politica{4,time.Second,time.Minute}
        occupato,assente:=errors.New("occupato"),errors.New("assente")
        for _,c:=range []struct{nome string; errori []error; valore int; finale error}{
            {"subito",[]error{nil},42,nil},
            {"successo dopo errore",[]error{fmt.Errorf("lettura: %w",occupato),nil},42,nil},
            {"permanente",[]error{assente},0,assente},
            {"permanente dopo errore",[]error{occupato,assente},0,assente},
        } {
            n:=0; inizio:=time.Now()
            v,err:=riprova(context.Background(),p,func(context.Context)(int,error){
                if n>=len(c.errori) {t.Fatalf("%s: tentativo in più",c.nome)}
                e:=c.errori[n];n++;return 42,e
            },func(e error)bool{return errors.Is(e,occupato)})
            if v!=c.valore || !errors.Is(err,c.finale) || n!=len(c.errori) || time.Since(inizio)!=time.Duration(n-1)*time.Second {
                t.Fatalf("%s: valore=%v, err=%v, tentativi=%d",c.nome,v,err,n)
            }
        }
    })
}

func TestStopDurantePausa(t *testing.T) {
    synctest.Test(t,func(t *testing.T){
        ctx,stop:=context.WithCancelCause(context.Background());defer stop(nil)
        p:=Politica{3,time.Hour,time.Hour}
        causa:=errors.New("utente ha chiuso")
        fine:=make(chan error,1); n:=0; inizio:=time.Now()
        go func(){
            _,err:=riprova(ctx,p,func(context.Context)(int,error){n++;return 0,errors.New("occupato")},func(error)bool{return true})
            fine<-err
        }()
        synctest.Wait()
        time.Sleep(25*time.Millisecond);stop(causa);synctest.Wait()
        select {case err:=<-fine:
            if err!=causa || n!=1 || time.Since(inizio)!=25*time.Millisecond {t.Fatal(err,n,time.Since(inizio))}
        default: t.Fatal("la cancellazione non ha interrotto la pausa")}
    })
}

func TestBudgetComplessivo(t *testing.T) {
    synctest.Test(t,func(t *testing.T){
        ctx,stop:=context.WithTimeout(context.Background(),250*time.Millisecond);defer stop()
        n:=0;inizio:=time.Now()
        _,err:=riprova(ctx,Politica{5,100*time.Millisecond,time.Second},func(c context.Context)(int,error){
            if c!=ctx {t.Fatal("contesto sostituito")}
            n++;time.Sleep(10*time.Millisecond);return 0,errors.New("lettura temporaneamente fallita")
        },func(error)bool{return true})
        if !errors.Is(err,context.DeadlineExceeded) || n!=2 || time.Since(inizio)!=250*time.Millisecond {t.Fatal(err,n,time.Since(inizio))}
    })
}

func TestBordiRetry(t *testing.T) {
    n:=0
    transitorio:=errors.New("transitorio")
    op:=func(context.Context)(int,error){n++;return 42,transitorio}
    ripetibile:=func(error)bool{return true}
    ctx:=context.Background()
    for _,p:=range []Politica{{0,1,1},{1,0,1},{1,2,1}} {
        if _,err:=riprova(ctx,p,op,ripetibile);err==nil || n!=0 {t.Fatal(p,err,n)}
    }
    p:=Politica{1,time.Hour,time.Hour}
    padre,stop:=context.WithCancel(ctx);stop()
    if _,err:=riprova(padre,p,op,ripetibile); !errors.Is(err,context.Canceled) || n!=0 {t.Fatal(err,n)}
    if v,err:=riprova(ctx,p,op,ripetibile); v!=0 || err!=transitorio || n!=1 {t.Fatal(v,err,n)}
    for _,ok:=range []bool{false,true} {
        padre,stop:=context.WithCancel(ctx)
        v,err:=riprova(padre,p,func(context.Context)(int,error){
            stop(); if ok {return 42,nil}; return 42,transitorio
        },ripetibile)
        if ok && (v!=42 || err!=nil) || !ok && (v!=0 || !errors.Is(err,context.Canceled)) {t.Fatal(ok,v,err)}
    }
}`);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=20", "-timeout=15s", ".");
});

test("Synctest Go: confine del timeout, stop anticipato e rilascio del worker", (t) => {
  const { cwd, go } = modulo(t, "Scadenze e cancellazione con context in Go");
  const teoria = blocchiDiCodice("Testare tempo e cancellazione con synctest in Go", "go");
  const ricette = blocchiPromemoria("Verificare timeout e cancellazione con synctest");
  assert.equal(teoria.length, 2);
  assert.equal(ricette.length, 2);
  const [lettura, confine] = teoria;
  const [pool] = blocchiPromemoria("Elaborare un lotto con un worker pool");
  scrivi(cwd, "lettura.go", lettura);
  scrivi(cwd, "lettura_test.go", confine);
  scrivi(cwd, "pool.go", pool);
  scrivi(cwd, "annulla_test.go", ricette[0]);
  scrivi(cwd, "rilascio_test.go", ricette[1]);
  go("vet", "./...");
  const flag = process.env.APPUNTI_GO_RACE === "1" ? ["-race"] : [];
  const eventi = go("test", ...flag, "-json", "-count=20", "-timeout=15s", ".")
    .split("\n").map(riga => JSON.parse(riga));
  for (const nome of ["TestConfineScadenza", "TestAnnullaPrimaDelTimeout", "TestPoolAttendeRilascio"]) {
    assert.equal(eventi.filter(e => e.Action === "pass" && e.Test === nome).length, 20, nome);
  }
  for (const [scarto, diagnostica] of [
    ["-time.Nanosecond", "lettura terminata prima del minuto"],
    ["+time.Nanosecond", "al minuto: finita=false"],
  ]) {
    const mutante = lettura.replace("WithTimeout(ctx, budget)", "WithTimeout(ctx, budget" + scarto + ")");
    assert.notEqual(mutante, lettura);
    scrivi(cwd, "lettura.go", mutante);
    assert.throws(() => go("test", "-run", "^TestConfineScadenza$", "-count=1", "-timeout=10s", "."),
      e => e.status === 1 && e.stdout.includes(diagnostica));
  }
});

test("Worker pool Go: limite, ordine, causa di arresto e attesa dei worker", (t) => {
  const nota = "Concorrenza limitata con un worker pool in Go";
  const { cwd, go } = modulo(t, nota);
  const blocchi = blocchiPromemoria("Elaborare un lotto con un worker pool");
  assert.equal(blocchi.length, 2);
  scrivi(cwd, "pool.go", blocchi[0]);
  scrivi(cwd, "pool_test.go", blocchi[1]);
  scrivi(cwd, "lotto_test.go", `package main
import ("context"; "errors"; "slices"; "strings"; "sync/atomic"; "testing")

func TestLimiteEOrdine(t *testing.T) {
    ctx,stop:=context.WithCancel(context.Background()); defer stop()
    ids:=[]string{"A","B","C","D"}
    porte:=map[string]chan struct{}{}
    for _,id:=range ids { porte[id]=make(chan struct{}) }
    entrati:=make(chan string,len(ids))
    var attivi atomic.Int32
    type risposta struct { valori []string; err error }
    fine:=make(chan risposta,1)
    go func(){
        valori,err:=elaboraLotto(ctx,ids,2,func(c context.Context,id string)(string,error){
            if n:=attivi.Add(1); n>2 { t.Errorf("%d callback attive",n) }
            defer attivi.Add(-1)
            entrati<-id
            select { case <-porte[id]: return "titolo "+id,nil; case <-c.Done(): return "",c.Err() }
        })
        fine<-risposta{valori,err}
    }()
    primi:=[]string{<-entrati,<-entrati}
    slices.Sort(primi)
    if !slices.Equal(primi,[]string{"A","B"}) || attivi.Load()!=2 { t.Fatal(primi,attivi.Load()) }
    close(porte["B"])
    if id:=<-entrati;id!="C" {t.Fatal(id)}
    close(porte["C"])
    if id:=<-entrati;id!="D" {t.Fatal(id)}
    close(porte["D"]);close(porte["A"])
    r:=<-fine
    if attivi.Load()!=0 || r.err!=nil || !slices.Equal(r.valori,[]string{"titolo A","titolo B","titolo C","titolo D"}) {t.Fatal(r)}
}

func TestErroreEAttesa(t *testing.T) {
    padre,stop:=context.WithCancel(context.Background()); defer stop()
    sentinella:=errors.New("catalogo indisponibile")
    attivo,annullato,rilascia:=make(chan struct{}),make(chan struct{}),make(chan struct{})
    fine:=make(chan error,1)
    go func(){
        v,err:=elaboraLotto(padre,[]string{"in corso","fallisce","in coda"},2,func(c context.Context,id string)(string,error){
            switch id {
            case "in corso": close(attivo); <-c.Done(); close(annullato); <-rilascia; return "",c.Err()
            case "fallisce": <-attivo; return "",sentinella
            default: t.Error("lavoro in attesa eseguito");return "",nil
            }
        })
        if v!=nil { t.Error("risultati parziali restituiti") }
        fine<-err
    }()
    <-annullato
    select { case err:=<-fine: close(rilascia); t.Fatalf("ritorno prima del worker: %v",err); default: }
    close(rilascia)
    if err:=<-fine; !errors.Is(err,sentinella) || !strings.Contains(err.Error(),"posizione 1") || padre.Err()!=nil { t.Fatal(err,padre.Err()) }
}

func TestBordi(t *testing.T) {
    ctx:=context.Background()
    var chiamate atomic.Int32
    copia:=func(_ context.Context,s string)(string,error){ chiamate.Add(1); return s,nil }
    for _,n:=range []int{0,-1} { if v,e:=elaboraLotto(ctx,[]string{"a"},n,copia); v!=nil || e==nil { t.Fatal(v,e) } }
    if _,e:=elaboraLotto(ctx,nil,2,nil); e==nil { t.Fatal("callback nil accettata") }
    if v,e:=elaboraLotto(ctx,nil,4,copia); len(v)!=0 || e!=nil { t.Fatal(v,e) }
    annullato,stop:=context.WithCancelCause(ctx)
    causa:=errors.New("catalogo chiuso");stop(causa)
    if v,e:=elaboraLotto(annullato,[]string{"a"},1,copia); v!=nil || !errors.Is(e,causa) || chiamate.Load()!=0 { t.Fatal(v,e) }
    ids:=[]string{"a","a","b"}
    if v,e:=elaboraLotto(ctx,ids,100,copia); !slices.Equal(v,ids) || e!=nil || chiamate.Load()!=3 { t.Fatal(v,e) }
}`);
  const flag = process.env.APPUNTI_GO_RACE === "1" ? ["-race"] : [];
  go("vet", "./...");
  assert.equal(go("run", ...flag, "."), esempio(nota, "text"));
  go("test", ...flag, "-count=10", "-timeout=30s", ".");
});

test("Canali: fine dei dati e interruzione senza un destinatario", (t) => {
  verificaConcorrente(t, "Goroutine, canali e select in Go", `package main
import ("testing"; "slices")
func TestFlusso(t *testing.T) {
    for _, titoli := range [][]string{nil, {"A", "B"}} {
        uscita := make(chan string)
        go pubblica(titoli, uscita, nil)
        var letti []string
        for s := range uscita { letti = append(letti, s) }
        if !slices.Equal(letti, titoli) { t.Fatal(letti) }
    }
    uscita := make(chan string)
    stop := make(chan struct{})
    fine := make(chan struct{})
    go func() { defer close(fine); pubblica([]string{"A"}, uscita, stop) }()
    close(stop)
    <-fine
    if _, ok := <-uscita; ok { t.Fatal("uscita ancora aperta") }
}`);
});

test("Context: dato, EOF, cancellazione del padre e scadenza", (t) => {
  verificaConcorrente(t, "Scadenze e cancellazione con context in Go", `package main
import ("testing"; "context"; "io"; "errors"; "time")
func TestAttendi(t *testing.T) {
    ch := make(chan string, 1)
    ch <- ""
    close(ch)
    if s, err := attendi(context.Background(), ch); s != "" || err != nil { t.Fatal(s, err) }
    if _, err := attendi(context.Background(), ch); !errors.Is(err, io.EOF) { t.Fatal(err) }
    padre, annulla := context.WithCancel(context.Background())
    defer annulla()
    figlio, rilascia := context.WithTimeout(padre, time.Hour)
    defer rilascia()
    annulla()
    if _, err := attendi(figlio, nil); !errors.Is(err, context.Canceled) { t.Fatal(err) }
    scaduto, fine := context.WithDeadline(context.Background(), time.Unix(0, 0))
    defer fine()
    if _, err := attendi(scaduto, nil); !errors.Is(err, context.DeadlineExceeded) { t.Fatal(err) }
}`);
});

test("Mutex: lettori e richieste concorrenti non prestano oltre lo stock", (t) => {
  verificaConcorrente(t, "Stato condiviso e mutex in Go", `package main
import ("testing"; "sync")
func TestScorte(t *testing.T) {
    for _, iniziali := range []int{0, 1, 13, 80} {
        s := &Scaffale{copie: iniziali}
        const richieste = 48
        var wg sync.WaitGroup
        avvio := make(chan struct{})
        var esiti [richieste]bool
        for i := range esiti {
            wg.Add(1)
            go func(i int) {
                defer wg.Done()
                <-avvio
                if v := s.Rimaste(); v < 0 || v > iniziali { t.Errorf("scorta %d", v) }
                esiti[i] = s.Presta()
            }(i)
        }
        close(avvio)
        wg.Wait()
        n := 0
        for _, ok := range esiti { if ok { n++ } }
        if n != min(iniziali, richieste) || s.Rimaste() != iniziali-n { t.Fatal(n, s.Rimaste()) }
    }
}`);
});

test("Generici: deduzione dei tipi, duplicati e rifiuto delle chiavi slice", (t) => {
  const nota = "Generici e vincoli di tipo in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "main_test.go", `package main
import "testing"
func TestIndice(t *testing.T) {
    type ID string
    type Riga struct { Chiave ID; N int }
    chiave := func(r Riga) ID { return r.Chiave }
    var indice map[ID]Riga = IndicePer([]Riga{{"A", 1}, {"A", 2}}, chiave)
    if len(indice) != 1 || indice["A"].N != 2 { t.Fatal(indice) }
    if n := len(IndicePer([]Riga(nil), chiave)); n != 0 { t.Fatal(n) }
}`);
  go("test", ".");
  scrivi(cwd, "chiave.go", `package main
var _ = IndicePer([]int{1}, func(int) []byte { return nil })`);
  assert.throws(() => go("build", "."), (e) => /comparable/.test(e.stderr));
});

for (const nota of [
  "Array e slice in Go",
  "Mappe in Go",
  "Stringhe, byte e rune in Go",
  "Struct e puntatori in Go",
]) {
  test(nota + ": il programma produce l'output della nota", (t) => {
    const { go } = modulo(t, nota);
    go("vet", "./...");
    assert.equal(go("run", "."), esempio(nota, "text"));
  });
}

function scrivi(cwd, file, contenuto) {
  const dest = join(cwd, file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, contenuto + "\n");
}

function comandoGo(riga) {
  const [binario, ...argomenti] = riga.split(" ");
  assert.equal(binario, "go");
  return argomenti;
}

function blocchiPromemoria(titolo, lang = "go") {
  const { tree } = parseNote("Programmazione/Go/Promemoria/Pagine/Go - " + titolo + ".md");
  return tree.children.filter((n) => n.type === "code" && n.lang === lang).map((n) => n.value);
}

function provaPromemoria(t, titolo, importa, componi, atteso, { concorrente = false } = {}) {
  const blocchi = blocchiPromemoria(titolo);
  assert.equal(blocchi.length, 3);
  const { cwd, go } = ambiente(t);
  go("mod", "init", "example.org/promemoria");
  const sorgente = componi(...blocchi);
  const pacchetti = importa.map((pkg) => JSON.stringify(pkg)).join("\n");
  scrivi(cwd, "main.go", `package main\nimport (\n${pacchetti}\n)\n${sorgente}`);
  go("vet", "./...");
  const flag = concorrente && process.env.APPUNTI_GO_RACE === "1" ? ["-race"] : [];
  assert.equal(go("run", ...flag, "."), atteso);
}

function eventiSlog(testo) {
  return testo.trim().split(/\r?\n/).map((riga) => {
    const { time, ...evento } = JSON.parse(riga);
    assert.equal(typeof time, "string");
    return evento;
  });
}

function aggiungiValidatoreHTTP(cwd) {
  const handler = blocchiPromemoria("Validare un body JSON HTTP");
  assert.equal(handler.length, 1);
  scrivi(cwd, "handler.go", handler[0]);
  const [unico, scheda] = blocchiPromemoria("Validare un documento JSON");
  scrivi(cwd, "scheda.go", 'package main\nimport ("encoding/json"; "fmt"; "io")\n' + unico + "\n" + scheda);
}

test("Problem Details Go: contratto del server e scelta del client", (t) => {
  const nota = "Errori HTTP con Problem Details in Go";
  const { cwd, go } = modulo(t, nota);
  aggiungiValidatoreHTTP(cwd);
  const file = blocchiPromemoria("Scrivere e leggere Problem Details");
  assert.equal(file.length, 2);
  scrivi(cwd, "problemi.go", file[0]);
  scrivi(cwd, "client.go", file[1]);
  scrivi(cwd, "esempio.json", esempio(nota, "json"));
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "problemi_test.go", String.raw`package main
import (
    "encoding/json"; "io"; "net/http"; "net/http/httptest"; "os"; "reflect"
    "strings"; "testing"; "testing/iotest"
)

func TestServer(t *testing.T) {
    const valido="{\"id\":1,\"copie\":0}"
    for _,c:=range []struct{nome,body,media,codifica,tipo string; stato int}{
        {"valida",valido,"application/json","","",204},
        {"formato",valido,"text/plain","","tipo-contenuto",415},
        {"compressione",valido,"application/json","gzip","codifica-contenuto",415},
        {"limite",strings.Repeat("x",1025),"application/json","","scheda-troppo-grande",413},
        {"documento","dato-privato","application/json","","scheda-non-valida",400},
        {"lettura","","application/json","","lettura-corpo",400},
    } {
        t.Run(c.nome,func(t *testing.T) {
            var body io.Reader=strings.NewReader(c.body)
            if c.nome=="lettura" { body=iotest.ErrReader(io.ErrUnexpectedEOF) }
            r:=httptest.NewRequest("POST","/schede/verifica",body)
            r.Header.Set("Content-Type",c.media)
            if c.codifica!="" { r.Header.Set("Content-Encoding",c.codifica) }
            w:=httptest.NewRecorder()
            verificaConProblemi(w,r)
            resp:=w.Result(); defer resp.Body.Close()
            if resp.StatusCode!=c.stato { t.Fatal(resp.StatusCode) }
            if c.stato==204 {
                if w.Body.Len()!=0 || resp.Header.Get("Content-Type")!="" { t.Fatal(w.Body,resp.Header) }
                return
            }
            var p map[string]any
            if resp.Header.Get("Content-Type")!="application/problem+json" || json.Unmarshal(w.Body.Bytes(),&p)!=nil { t.Fatal(resp.Header,w.Body.String()) }
            if p["type"]!=tipiProblema+c.tipo || p["status"]!=float64(c.stato) || p["title"]=="" || strings.Contains(w.Body.String(),"dato-privato") { t.Fatal(p) }
            if c.nome=="formato" {
                dati,err:=os.ReadFile("esempio.json"); if err!=nil { t.Fatal(err) }
                var atteso map[string]any
                if json.Unmarshal(dati,&atteso)!=nil || !reflect.DeepEqual(p,atteso) { t.Fatal(p,atteso) }
                if resp.Header.Get("Accept")!="application/json" || resp.Header.Get("Accept-Encoding")!="" { t.Fatal(resp.Header) }
            }
            if c.nome=="compressione" && resp.Header.Get("Accept-Encoding")!="identity" { t.Fatal(resp.Header) }
        })
    }
}

func TestClient(t *testing.T) {
    const media="application/problem+json"
    noto:="{\"type\":\""+tipiProblema+"tipo-contenuto\",\"title\":\"Unsupported format\",\"estensione\":[1]}"
    for _,c:=range []struct{nome string; stato int; tipo,body,atteso string}{
        {"ignora lingua ed estensioni",415,media,noto,"invia application/json"},
        {"usa stato HTTP anche se il corpo dice altro",502,media,noto[:len(noto)-1]+",\"status\":415}","HTTP 502"},
        {"nessun tipo",415,media,"{\"title\":\"richiesto application/json\"}","HTTP 415"},
        {"tipo ignoto",415,media,"{\"type\":\"https://altro.example/problema\"}","HTTP 415"},
        {"tipo non stringa",415,media,"{\"type\":42}","HTTP 415"},
        {"HTML da proxy",502,"text/html","<html></html>","HTTP 502"},
        {"media errato",415,"application/json",noto,"HTTP 415"},
        {"JSON rotto",415,media,noto+"{}","HTTP 415"},
        {"limite esatto",415,media,noto+strings.Repeat(" ",16384-len(noto)),"invia application/json"},
        {"oltre il limite",415,media,noto+strings.Repeat(" ",16385-len(noto)),"HTTP 415"},
    } {
        t.Run(c.nome,func(t *testing.T){
            r:=&http.Response{StatusCode:c.stato,Header:make(http.Header),Body:io.NopCloser(strings.NewReader(c.body))}
            defer r.Body.Close()
            r.Header.Set("Content-Type",c.tipo)
            if azione:=azioneScheda(r); azione!=c.atteso { t.Fatal(azione) }
        })
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Body JSON HTTP Go: formato, soglia in byte e documento singolo", (t) => {
  const nota = "Ricevere JSON in un endpoint HTTP in Go";
  const { cwd, go } = modulo(t, nota);
  aggiungiValidatoreHTTP(cwd);
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "handler_test.go", String.raw`package main
import ("io"; "net/http/httptest"; "strings"; "testing"; "testing/iotest")

func TestDocumento(t *testing.T) {
    const valido="{\"id\":1,\"copie\":0}"
    esatto:=valido+strings.Repeat(" ",1024-len(valido))
    for _,c:=range []struct{nome,corpo string; stato int}{
        {"zero copie",valido,204},{"al limite",esatto,204},{"oltre il limite",esatto+" ",413},
        {"malformato e troppo grande",strings.Repeat("!",1025),413},
        {"vuoto","",400},{"null","null",400},{"array","[]",400},{"incompleto","{",400},
        {"campo ignoto","{\"id\":1,\"copie\":1,\"altro\":0}",400},
        {"campo mancante","{\"id\":1}",400},{"copie negative","{\"id\":1,\"copie\":-1}",400},
        {"due documenti",valido+valido,400},{"coda malformata",valido+"!",400},
        {"spazi alla fine",valido+"\r\n\t",204},
    } {
        t.Run(c.nome,func(t *testing.T){
            r:=httptest.NewRequest("POST","/schede/verifica",strings.NewReader(c.corpo))
            r.ContentLength=-1
            r.Header.Set("Content-Type","Application/JSON; charset=\"UTF-8\"")
            r.Header.Set("Content-Encoding","identity")
            w:=httptest.NewRecorder()
            verificaScheda(w,r)
            if w.Code!=c.stato { t.Fatalf("stato %d: %s",w.Code,w.Body.String()) }
            switch c.stato {
            case 204: if w.Body.Len()!=0 { t.Fatal("204 con corpo") }
            case 400: if w.Body.String()!="scheda JSON non valida\n" { t.Fatal(w.Body.String()) }
            case 413: if w.Body.String()!="scheda oltre 1024 byte\n" { t.Fatal(w.Body.String()) }
            }
        })
    }
}

type senzaLettura struct{ t *testing.T }
func (s senzaLettura) Read([]byte)(int,error){ s.t.Fatal("letto il body prima degli header");return 0,io.EOF }

func TestFormato(t *testing.T){
    for _,c:=range []struct{nome string; tipi,codifiche []string}{
        {"tipo assente",nil,nil},{"tipo errato",[]string{"text/plain"},nil},
        {"tipo duplicato",[]string{"application/json","text/plain"},nil},
        {"tipo con suffisso",[]string{"application/problem+json"},nil},
        {"charset non ammesso",[]string{"application/json; charset=iso-8859-1"},nil},
        {"parametro malformato",[]string{"application/json; charset"},nil},
        {"compressione",[]string{"application/json"},[]string{"gzip"}},
        {"codifiche multiple",[]string{"application/json"},[]string{"identity","gzip"}},
    } {
        t.Run(c.nome,func(t *testing.T){
            r:=httptest.NewRequest("POST","/schede/verifica",senzaLettura{t})
            r.Header.Set("Accept","application/json")
            for _,v:=range c.tipi { r.Header.Add("Content-Type",v) }
            for _,v:=range c.codifiche { r.Header.Add("Content-Encoding",v) }
            w:=httptest.NewRecorder(); verificaScheda(w,r)
            if w.Code!=415 { t.Fatal(w.Code) }
            if len(c.codifiche)>0 {
                if w.Header().Get("Accept-Encoding")!="identity" { t.Fatal(w.Header()) }
            } else if w.Header().Get("Accept")!="application/json" || w.Header().Get("Accept-Encoding")!="" { t.Fatal(w.Header()) }
        })
    }
}

func TestLetturaInterrotta(t *testing.T) {
    r:=httptest.NewRequest("POST","/schede/verifica",iotest.ErrReader(io.ErrUnexpectedEOF))
    r.Header.Set("Content-Type","application/json")
    w:=httptest.NewRecorder(); verificaScheda(w,r)
    if w.Code!=400 || w.Body.String()!="corpo non leggibile\n" { t.Fatal(w.Code,w.Body.String()) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Middleware HTTP Go: ID, durata, ordine e isolamento delle richieste", (t) => {
  const { cwd, go } = modulo(t, "Middleware HTTP e log per richiesta in Go");
  const blocchi = blocchiPromemoria("Correlare e misurare richieste HTTP");
  assert.equal(blocchi.length, 2);
  for (const [i, file] of ["id.go", "durata.go"].entries()) scrivi(cwd, file, blocchi[i]);
  const bin = join(cwd, process.platform === "win32" ? "catalogo.exe" : "catalogo");
  go("build", "-o", bin, ".");
  const p = spawnSync(bin, [], { cwd, encoding: "utf8", timeout: 10000 });
  assert.ifError(p.error);
  assert.equal(p.status, 0, p.stderr);
  const righe = p.stdout.trim().split(/\r?\n/);
  assert.equal(righe.length, 2);
  const a = /^\/scheda: 200 id=(\S+)$/.exec(righe[0])?.[1];
  const b = /^\/assente: 404 id=(\S+)$/.exec(righe[1])?.[1];
  assert.ok(a && b && a !== b);
  const eventi = eventiSlog(p.stderr);
  assert.deepEqual(eventi.map(e => [e.msg, e.request_id]), [
    ["scheda letta", a], ["fine handler", a], ["fine handler", b],
  ]);
  for (const e of eventi.slice(1)) {
    assert.ok(Number.isInteger(e.durata_us) && e.durata_us >= 0);
    assert.equal(e.ritorno_normale, true);
  }
  scrivi(cwd, "middleware_test.go", `package main
import (
    "bytes"; "context"; "encoding/json"; "errors"; "log/slog"; "net/http"
    "net/http/httptest"; "strings"; "testing"; "time"
)

func righe(t *testing.T, log *bytes.Buffer) []map[string]any {
    t.Helper()
    var eventi []map[string]any
    for _,riga:=range strings.Split(strings.TrimSpace(log.String()),"\\n") {
        var e map[string]any
        if err:=json.Unmarshal([]byte(riga),&e); err!=nil { t.Fatal(err) }
        eventi=append(eventi,e)
    }
    return eventi
}

func TestRichiesteSovrapposte(t *testing.T) {
    var buf bytes.Buffer
    base:=slog.New(slog.NewJSONHandler(&buf,nil))
    dentro,libera:=make(chan struct{},2),make(chan struct{})
    app:=conID(misuraDurata(base,http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
        dentro<-struct{}{}
        <-libera
        loggerRichiesta(r.Context(),base).InfoContext(r.Context(),"interna","caso",r.Method)
        w.WriteHeader(http.StatusAccepted)
    })))
    type risposta struct { metodo,id string; stato int }
    esiti:=make(chan risposta,2)
    for _,metodo:=range []string{"GET","POST"} {
        go func(m string){
            w:=httptest.NewRecorder()
            r:=httptest.NewRequest(m,"/scheda?token=segreto-query",nil)
            r.Header.Set("X-Request-ID","id-client")
            r.Header.Set("Authorization","segreto-header")
            app.ServeHTTP(w,r)
            resp:=w.Result()
            defer resp.Body.Close()
            esiti<-risposta{m,resp.Header.Get("X-Request-ID"),resp.StatusCode}
        }(metodo)
    }
    <-dentro; <-dentro; close(libera)
    ids:=map[string]string{}
    for i:=0;i<2;i++ { r:=<-esiti; ids[r.metodo]=r.id; if r.stato!=202 { t.Fatal(r) } }
    if ids["GET"]=="" || ids["POST"]=="" || ids["GET"]==ids["POST"] { t.Fatal(ids) }
    for _,v:=range []string{"id-client","segreto-query","segreto-header"} {
        if strings.Contains(buf.String(),v) { t.Fatalf("valore inatteso nel log: %s",v) }
    }
    eventi:=righe(t,&buf)
    if len(eventi)!=4 { t.Fatal(eventi) }
    for metodo,id:=range ids {
        var sequenza []string
        for _,e:=range eventi {
            if e["request_id"]!=id { continue }
            if e["msg"]=="interna" && e["caso"]!=metodo { t.Fatal(e,metodo) }
            sequenza=append(sequenza,e["msg"].(string))
        }
        if strings.Join(sequenza,",")!="interna,fine handler" { t.Fatal(id,sequenza) }
    }
}

func TestOrdineEDurata(t *testing.T) {
    var buf bytes.Buffer
    base:=slog.New(slog.NewJSONHandler(&buf,nil))
    ctx,stop:=context.WithCancel(context.Background()); stop()
    req:=httptest.NewRequest("GET","/",nil).WithContext(ctx)
    var interna time.Duration
    h:=http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
        inizio:=time.Now()
        if !errors.Is(r.Context().Err(),context.Canceled) { t.Fatal("cancellazione persa") }
        loggerRichiesta(r.Context(),base).InfoContext(r.Context(),"dentro")
        time.Sleep(10*time.Millisecond)
        interna=time.Since(inizio)
    })
    misuraDurata(base,conID(h)).ServeHTTP(httptest.NewRecorder(),req)
    esiti:=righe(t,&buf)
    if len(esiti)!=2 || esiti[0]["request_id"]==nil || esiti[1]["request_id"]!=nil { t.Fatal(esiti) }
    if esiti[1]["durata_us"].(float64)<float64(interna.Microseconds()) { t.Fatal("durata calcolata prima del ritorno") }
}

func TestPanic(t *testing.T) {
    var buf bytes.Buffer
    base:=slog.New(slog.NewJSONHandler(&buf,nil))
    h:=conID(misuraDurata(base,http.HandlerFunc(func(http.ResponseWriter,*http.Request){panic("stop")})))
    func(){
        defer func(){ if recover()!="stop" { t.Fatal("panic non propagato") } }()
        h.ServeHTTP(httptest.NewRecorder(),httptest.NewRequest("GET","/",nil))
    }()
    esiti:=righe(t,&buf)
    if len(esiti)!=1 || esiti[0]["ritorno_normale"]!=false || esiti[0]["request_id"]==nil { t.Fatal(esiti) }
}`);
  go("vet", "./...");
  const flag = process.env.APPUNTI_GO_RACE === "1" ? ["-race"] : [];
  go("test", ...flag, "-count=3", "-timeout=25s", ".");
});

test("Arresto HTTP Go: risposta attiva, nuovo listener chiuso, timeout ed errore di servizio", (t) => {
  const { cwd, go } = modulo(t, "Arresto ordinato di un server HTTP in Go");
  const blocchi = blocchiPromemoria("Fermare un server HTTP");
  assert.equal(blocchi.length, 1);
  scrivi(cwd, "server.go", blocchi[0]);
  scrivi(cwd, "server_test.go", `package main
import (
    "context"; "errors"; "io"; "net"; "net/http"; "net/http/httptest"; "testing"; "time"
)

type listenerOsservato struct {
    net.Listener
    chiuso chan struct{}
}
func (l *listenerOsservato) Close() error {
    err := l.Listener.Close()
    close(l.chiuso)
    return err
}

func TestArresto(t *testing.T) {
    for _, forza := range []bool{false,true} {
        nome := "risposta_completa"
        if forza { nome = "tempo_scaduto" }
        t.Run(nome,func(t *testing.T) {
            ln,err:=net.Listen("tcp","127.0.0.1:0")
            if err!=nil { t.Fatal(err) }
            l:=&listenerOsservato{ln,make(chan struct{})}
            avviato,libera,uscito:=make(chan struct{}),make(chan struct{}),make(chan struct{})
            defer func(){ select { case <-libera: default: close(libera) } }()
            srv:=&http.Server{Handler:http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
                close(avviato)
                defer close(uscito)
                select { case <-libera: io.WriteString(w,"scheda completa")
                case <-r.Context().Done(): }
            })}
            segnale,stop:=context.WithCancel(context.Background())
            defer stop()
            attesa:=10*time.Second
            if forza { attesa=40*time.Millisecond }
            fine:=make(chan error,1)
            go func(){ fine<-serviFinoA(segnale,srv,l,attesa) }()
            defer srv.Close()
            type risposta struct { corpo string; err error }
            esito:=make(chan risposta,1)
            go func(){
                client:=&http.Client{Transport:&http.Transport{DisableKeepAlives:true},Timeout:15*time.Second}
                resp,err:=client.Get("http://"+ln.Addr().String())
                if err!=nil { esito<-risposta{"",err};return }
                defer resp.Body.Close()
                b,err:=io.ReadAll(resp.Body)
                esito<-risposta{string(b),err}
            }()
            select {
            case <-avviato:
            case r:=<-esito: t.Fatalf("richiesta non arrivata all'handler: %+v",r)
            }
            stop()
            <-l.chiuso
            if !forza {
                conn,err:=net.DialTimeout("tcp",ln.Addr().String(),300*time.Millisecond)
                if err==nil { conn.Close(); t.Fatal("accettata nuova connessione") }
                select { case err:=<-fine: t.Fatalf("arresto prima della risposta: %v",err); default: }
                close(libera)
            }
            err=<-fine
            r:=<-esito
            <-uscito
            if forza {
                if !errors.Is(err,context.DeadlineExceeded) || r.err==nil { t.Fatalf("server=%v client=%+v",err,r) }
            } else if err!=nil || r.err!=nil || r.corpo!="scheda completa" { t.Fatalf("server=%v client=%+v",err,r) }
        })
    }
}

func TestErroreDiServe(t *testing.T) {
    ln,err:=net.Listen("tcp","127.0.0.1:0")
    if err!=nil { t.Fatal(err) }
    ln.Close()
    if err:=serviFinoA(context.Background(),&http.Server{},ln,time.Second); !errors.Is(err,net.ErrClosed) {
        t.Fatalf("errore di ascolto perso: %v",err)
    }
}

func TestScheda(t *testing.T) {
    w:=httptest.NewRecorder()
    scheda(w,httptest.NewRequest("GET","/scheda",nil))
    if w.Code!=200 || w.Body.String()!="Titolo: Reti\\n" { t.Fatal(w.Code,w.Body.String()) }
    ctx,stop:=context.WithCancel(context.Background()); stop()
    w=httptest.NewRecorder()
    scheda(w,httptest.NewRequest("GET","/scheda",nil).WithContext(ctx))
    if w.Body.Len()!=0 { t.Fatal("risposta scritta dopo la cancellazione") }
}`);
  go("vet", "./...");
  go("build", ".");
  go("test", "-count=2", "-timeout=45s", ".");
});

test("Configurazione CLI Go: il riepilogo mostra ogni livello per campo", (t) => {
  const nota = "Configurare una CLI Go da file ambiente e flag";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
});

test("Promemoria Go: configurazione CLI, presenza, precedenza ed errori", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Combinare file ambiente e flag", "main",
    ["bytes", "encoding/json", "flag", "fmt", "io", "strconv"]);
  scrivi(cwd, "main.go", esempio("Configurare una CLI Go da file ambiente e flag"));
  const [unico] = blocchiPromemoria("Validare un documento JSON");
  scrivi(cwd, "unico.go", 'package main\nimport ("encoding/json"; "fmt"; "io")\n' + unico);
  scrivi(cwd, "config_test.go", String.raw`package main
import ("bytes"; "errors"; "flag"; "io"; "os"; "path/filepath"; "strings"; "testing")

func TestPrecedenza(t *testing.T) {
    const file = "{\"limite\":50,\"numeri\":true}"
    for _, tc := range []struct {
        nome, json string
        env map[string]string
        args []string
        attesa Config
    }{
        {"base","",nil,nil,Config{20,false}},
        {"file",file,nil,nil,Config{50,true}},
        {"ambiente",file,map[string]string{"CATALOGO_LIMITE":"5"},nil,Config{5,true}},
        {"zero nel file","{\"limite\":0}",nil,nil,Config{0,false}},
        {"eredita da null","{\"limite\":null}",nil,nil,Config{20,false}},
        {"zero e false in ambiente",file,map[string]string{"CATALOGO_LIMITE":"0","CATALOGO_NUMERI":"false"},nil,Config{0,false}},
        {"zero e false nei flag",file,map[string]string{"CATALOGO_LIMITE":"5"},[]string{"-numeri=false","-limite=0"},Config{0,false}},
        {"flag omesso",file,nil,[]string{"-limite=4"},Config{4,true}},
    } {
        t.Run(tc.nome,func(t *testing.T) {
            args := tc.args
            if tc.json != "" { args=append([]string{"-config","dati.json"},args...) }
            leggi := func(p string)([]byte,error) {
                if tc.json == "" || p != "dati.json" { t.Fatalf("lettura inattesa: %q",p) }
                return []byte(tc.json),nil
            }
            cerca := func(k string)(string,bool) { v,ok:=tc.env[k]; return v,ok }
            c,err:=configura(args,leggi,cerca,io.Discard)
            if err!=nil || c!=tc.attesa { t.Fatal(c,err) }
        })
    }
}

func TestInputRifiutato(t *testing.T) {
    for _,tc:=range []struct{ file string; env map[string]string; args []string; fonte string }{
        {"{",nil,nil,"cfg"}, {"{} {}",nil,nil,"cfg"}, {"null",nil,nil,"cfg"},
        {"{\"extra\":1}",nil,nil,"cfg"}, {"{\"limite\":-2}",nil,[]string{"-limite=5"},"file"},
        {"{}",map[string]string{"CATALOGO_LIMITE":""},[]string{"-limite=5"},"CATALOGO_LIMITE"},
        {"{}",map[string]string{"CATALOGO_NUMERI":"forse"},nil,"CATALOGO_NUMERI"},
        {"{}",nil,[]string{"-limite=-1"},"flag"}, {"{}",nil,[]string{"-numeri","false"},"argomento"},
    } {
        c,err:=configura(append([]string{"-config=cfg"},tc.args...),
            func(string)([]byte,error){return []byte(tc.file),nil},
            func(k string)(string,bool){s,ok:=tc.env[k];return s,ok},io.Discard)
        if err==nil || !strings.Contains(err.Error(),tc.fonte) || c!=(Config{}) { t.Fatal(tc,c,err) }
    }
}

func TestSorgentiRealiEAiuto(t *testing.T) {
    var diag bytes.Buffer
    if _,err:=configura([]string{"-h"},nil,nil,&diag); !errors.Is(err,flag.ErrHelp) || diag.Len()==0 { t.Fatal(err,diag.String()) }
    dir:=t.TempDir()
    p:=filepath.Join(dir,"catalogo.json")
    if _,err:=configura([]string{"-config",p},os.ReadFile,nil,io.Discard); !errors.Is(err,os.ErrNotExist) { t.Fatal(err) }
    if err:=os.WriteFile(p,[]byte("{\"limite\":17,\"numeri\":true}"),0600); err!=nil { t.Fatal(err) }
    t.Setenv("CATALOGO_LIMITE","8")
    t.Setenv("CATALOGO_NUMERI","true")
    c,err:=configura([]string{"-config",p,"-numeri=false"},os.ReadFile,os.LookupEnv,io.Discard)
    if err!=nil || c!=(Config{8,false}) { t.Fatal(c,err) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Scrittura JSON Go: omissione, zero esplicito, null e lista vuota", (t) => {
  const nota = "Scrivere JSON in Go";
  const { cwd, go } = modulo(t, nota);
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "tag_test.go", String.raw`package main
import ("encoding/json"; "testing"; "time")

func TestOmitZero(t *testing.T) {
    type Tag struct {
        Vuota []string "json:\"vuota,omitempty\""
        Zero []string "json:\"zero,omitzero\""
        Data time.Time "json:\"data,omitzero\""
    }
    for _, tc := range []struct{ v Tag; json string }{
        {Tag{}, "{}"}, {Tag{Vuota: []string{}, Zero: []string{}}, "{\"zero\":[]}"},
        {Tag{Data:time.Unix(0,0).UTC()}, "{\"data\":\"1970-01-01T00:00:00Z\"}"},
    } {
        b, err := json.Marshal(tc.v)
        if err != nil || string(b) != tc.json { t.Fatal(string(b), err) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Promemoria Go: scrittura JSON, tre stati, catalogo e righe parziali", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Esportare documenti e righe JSON", "catalogo", ["encoding/json", "fmt", "io"]);
  scrivi(cwd, "export_test.go", String.raw`package catalogo
import ("bytes"; "encoding/json"; "errors"; "math"; "strings"; "testing")

func TestCopie(t *testing.T) {
    zero := 0
    for _, tc := range []struct{ p bool; n *int; atteso string }{
        {false,nil,"{}"}, {true,nil,"{\"copie\":null}"}, {true,&zero,"{\"copie\":0}"},
    } {
        b, err := aggiornaCopie(tc.p,tc.n)
        if err != nil || string(b) != tc.atteso { t.Fatal(string(b), err) }
    }
}

func TestCatalogo(t *testing.T) {
    for _, titoli := range [][]string{nil, {}, {"Reti", "Go"}} {
        b, err := esportaCatalogo(titoli)
        if err != nil { t.Fatal(err) }
        var campi map[string]json.RawMessage
        if err := json.Unmarshal(b, &campi); err != nil { t.Fatal(err) }
        var ottenuti []string
        if err := json.Unmarshal(campi["titoli"], &ottenuti); err != nil || ottenuti == nil ||
            len(ottenuti) != len(titoli) { t.Fatal(string(b), err) }
        for i := range titoli { if titoli[i] != ottenuti[i] { t.Fatal(ottenuti) } }
    }
}

type scritturaParziale struct { bytes.Buffer; causa error }
func (w *scritturaParziale) Write(p []byte) (int,error) {
    n,_ := w.Buffer.Write(p[:1])
    return n,w.causa
}

func TestRighe(t *testing.T) {
    var b bytes.Buffer
    if err := scriviValutazioni(&b,nil); err != nil || b.Len() != 0 { t.Fatal(b.String(),err) }
    prima := Valutazione{"Parte 1\nParte 2",3.5}
    seconda := Valutazione{"Go",4}
    if err := scriviValutazioni(&b,[]Valutazione{prima,seconda}); err != nil { t.Fatal(err) }
    righe := strings.Split(b.String(),"\n")
    if len(righe) != 3 || righe[2] != "" { t.Fatal(righe) }
    for i, atteso := range []Valutazione{prima,seconda} {
        var v Valutazione
        if err := json.Unmarshal([]byte(righe[i]),&v); err != nil || v != atteso { t.Fatal(v,err) }
    }
    b.Reset()
    err := scriviValutazioni(&b,[]Valutazione{prima,{"non numerico",math.NaN()},seconda})
    var codifica *json.UnsupportedValueError
    if !errors.As(err,&codifica) || !strings.Contains(err.Error(),"record 2") ||
        b.String() != righe[0]+"\n" { t.Fatal(b.String(),err) }
    w := &scritturaParziale{causa:errors.New("destinazione interrotta")}
    err = scriviValutazioni(w,[]Valutazione{prima,seconda})
    if !errors.Is(err,w.causa) || !strings.Contains(err.Error(),"record 1") || w.String() != "{" { t.Fatal(w.String(),err) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("JSON Go: lo stesso ID in una struct e in una mappa dinamica", (t) => {
  const nota = "Decodificare JSON in Go";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
});

test("Promemoria Go: JSON, documento singolo, contratto e precisione", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Validare un documento JSON", "catalogo", ["encoding/json", "fmt", "io"]);
  scrivi(cwd, "json_test.go", String.raw`package catalogo
import ("encoding/json"; "errors"; "io"; "strings"; "testing")

func TestDocumento(t *testing.T) {
    for _, tc := range []struct{ input string; valido bool }{
        {"",false}, {"  ",false}, {"null",true}, {"0 \n\t",true},
        {"{} null",false}, {"{} {",false}, {"{} coda",false}, {"[",false},
    } {
        var v any
        err := decodificaUnico(json.NewDecoder(strings.NewReader(tc.input)), &v)
        if (err == nil) != tc.valido { t.Fatal(tc, err) }
        if tc.input == "" && !errors.Is(err, io.EOF) { t.Fatal(err) }
    }
}

func TestScheda(t *testing.T) {
    for _, tc := range []struct{ input string; attesa Scheda }{
        {"{\"id\":9007199254740993,\"copie\":0}\n", Scheda{9007199254740993,0}},
        {"{\"ID\":1,\"copie\":2,\"copie\":3}", Scheda{1,3}},
    } {
        v, err := leggiScheda(strings.NewReader(tc.input))
        if err != nil || v != tc.attesa { t.Fatal(tc.input, v, err) }
    }
    for _, s := range []string{"null","{}","[]","{\"id\":1}", "{\"id\":1,\"copie\":null}",
        "{\"id\":1,\"copie\":-1}", "{\"copie\":0}", "{\"id\":0,\"copie\":0}",
        "{\"id\":1,\"copie\":0,\"extra\":2}", "{\"id\":1,\"copie\":\"0\"}",
        "{\"id\":1,\"copie\":0} {}"} {
        if v, err := leggiScheda(strings.NewReader(s)); err == nil || v != (Scheda{}) { t.Fatal(s,v,err) }
    }
}

func TestID(t *testing.T) {
    for _, tc := range []struct{ s string; n int64 }{
        {"{\"id\":9007199254740993,\"altro\":[1,2]}",9007199254740993},
        {"{\"id\":9223372036854775807}",9223372036854775807},
    } {
        if n, err := leggiID(strings.NewReader(tc.s)); err != nil || n != tc.n { t.Fatal(tc,n,err) }
    }
    for _, s := range []string{"{}", "null","{\"id\":null}", "{\"id\":\"42\"}", "{\"id\":0}", "{\"id\":-1}",
        "{\"id\":1.5}", "{\"id\":1e3}", "{\"id\":9223372036854775808}", "{\"id\":42} []"} {
        if n, err := leggiID(strings.NewReader(s)); err == nil || n != 0 { t.Fatal(s,n,err) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("iota Go: dominio degli stati e codici stabili dopo una rinumerazione", (t) => {
  const nota = "Costanti tipizzate e iota in Go";
  const memo = "Usare codici stabili per gli stati di un ordine";
  const { cwd, go } = modulo(t, nota);
  const blocchi = blocchiPromemoria(memo);
  assert.equal(blocchi.length, 2);
  scrivi(cwd, "codici.go", blocchi[0]);
  scrivi(cwd, "codici_test.go", blocchi[1]);
  scrivi(cwd, "dominio_test.go", `package main
import ("encoding/json"; "strconv"; "testing")

func TestDominio(t *testing.T) {
    for n := 0; n < 256; n++ {
        s := StatoOrdine(n)
        noto := s == StatoCreato || s == StatoPagato || s == StatoSpedito
        codice, ok := s.Codice()
        if s.Valido() != noto || ok != noto || (!ok && codice != "") {
            t.Fatalf("stato %d: valido=%t, codice=%q, ok=%t", s, s.Valido(), codice, ok)
        }
    }
    for _, codice := range []string{"", "2", "PAID", "unknown"} {
        s, err := LeggiStato(codice)
        if err == nil || s != StatoNonImpostato { t.Fatalf("%q: %d, %v", codice, s, err) }
    }
}

func TestPosizione(t *testing.T) {
    const (
        a, b = iota, iota
        _, _ = iota, iota
        c = iota
    )
    const reset = iota
    if a != 0 || b != 0 || c != 2 || reset != 0 { t.Fatal(a, b, c, reset) }
}

func TestJSON(t *testing.T) {
    indice, err := json.Marshal(StatoPagato)
    if err != nil || string(indice) != strconv.Itoa(int(StatoPagato)) { t.Fatal(string(indice), err) }
    codice, ok := StatoPagato.Codice()
    if !ok { t.Fatal("codice pagato assente") }
    wire, err := json.Marshal(codice)
    if err != nil || string(wire) != strconv.Quote("paid") { t.Fatal(string(wire), err) }
}
`);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=1", ".");

  const sorgente = esempio(nota);
  const conNuovoStato = sorgente.replace("\n\tStatoPagato\n", "\n\tStatoInVerifica\n\tStatoPagato\n");
  assert.notEqual(conNuovoStato, sorgente);
  scrivi(cwd, "main.go", conNuovoStato);
  assert.match(go("run", "."), /^pagato: 3, valido: true$/m);
  go("test", "-count=1", ".");
});

test("Tipi e alias Go: identità degli ID, costanti e metodi", (t) => {
  const nota = "Tipi definiti e alias in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  const valide = "package main\nvar _ = ricevuta(12, 7)\nvar _ = ricevuta(IDVolume(IDUtente(12)), 7)\n";
  scrivi(cwd, "confini.go", valide);
  go("build", ".");
  for (const [codice, motivo] of [
    ["func scambia(v IDVolume, u IDUtente) { ricevuta(u, v) }", /cannot use u .* as IDVolume/],
    ["var n uint64 = 12; var _ IDVolume = n", /cannot use n .* as IDVolume/],
    ["type Altro IDVolume; var _ = Altro(1).Chiave()", /Chiave undefined/],
    ["func casi(x any) { switch x.(type) { case IDVolume: case IDLibro: } }", /duplicate case/],
  ]) {
    scrivi(cwd, "confini.go", valide + codice);
    assert.throws(() => go("build", "."), e => e.status > 0 && motivo.test(e.stderr));
  }
});

test("Tipi e alias Go: migrazione del nome pubblico da un package esterno", (t) => {
  const memo = "Rinominare un tipo pubblico con un alias";
  const blocchi = blocchiPromemoria(memo);
  assert.equal(blocchi.length, 2);
  const [api, consumatore] = blocchi;
  const [init, verifica] = blocchiPromemoria(memo, "sh");
  const { cwd, go } = ambiente(t);
  go(...comandoGo(init));
  scrivi(cwd, "catalogo/id_test.go", consumatore);
  for (const [nomeDefinito, sorgente] of [
    ["IDVolume", api],
    ["IDLibro", api.replace(/\b(IDLibro|IDVolume)\b/g, nome => nome === "IDLibro" ? "IDVolume" : "IDLibro")],
  ]) {
    scrivi(cwd, "catalogo/id.go", sorgente);
    scrivi(cwd, "catalogo/nome_test.go", `package catalogo_test
import ("fmt"; "testing"; "example.org/biblioteca/catalogo")
func TestNome(t *testing.T) {
    for _, v := range []any{catalogo.IDVolume(12), catalogo.IDLibro(12)} {
        if got := fmt.Sprintf("%T", v); got != "catalogo.${nomeDefinito}" { t.Fatal(got) }
    }
}`);
    go("vet", "./...");
    go(...comandoGo(verifica));
  }
  scrivi(cwd, "catalogo/id.go", api.replace("type IDLibro = IDVolume", "type IDLibro IDVolume"));
  assert.throws(() => go(...comandoGo(verifica)), e => e.status > 0 && /prima\.Chiave undefined/.test(e.stderr));
});

test("Asserzioni Go: tipo definito, stringa e nil tipizzato nel catalogo", (t) => {
  const nota = "Asserzioni di tipo e type switch in Go";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
});

test("Promemoria Go: tipi dinamici, campi, seek opzionale e formati", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Verificare il tipo di un valore", "catalogo", ["fmt", "io"]);
  scrivi(cwd, "tipi_test.go", String.raw`package catalogo
import ("bytes"; "errors"; "io"; "strings"; "testing")

type codice string
type alias = string

func TestCampo(t *testing.T) {
    campi := map[string]any{"vuoto":"", "nullo":nil, "codice":codice("A"), "alias":alias("A")}
    for _, tc := range []struct{ chiave, valore, problema string }{
        {"manca", "", "assente"}, {"vuoto", "", ""}, {"alias", "A", ""},
        {"nullo", "", "attesa string"}, {"codice", "", "attesa string"},
    } {
        v, err := campoTesto(campi, tc.chiave)
        if v != tc.valore || (tc.problema == "") != (err == nil) { t.Fatal(tc, v, err) }
        if err != nil && !strings.Contains(err.Error(), tc.problema) { t.Fatal(tc, err) }
    }
}

type seekFallito struct { io.Reader; err error }
func (s seekFallito) Seek(int64, int) (int64, error) { return 0,s.err }

func TestCapacita(t *testing.T) {
    r := strings.NewReader("Reti")
    if _, err := r.Seek(2, io.SeekStart); err != nil { t.Fatal(err) }
    if ok, err := riavvolgi(r); !ok || err != nil { t.Fatal(ok, err) }
    if b, err := r.ReadByte(); b != 'R' || err != nil { t.Fatal(b, err) }
    if ok, err := riavvolgi(bytes.NewBufferString("Reti")); ok || err != nil { t.Fatal(ok, err) }
    interrotto := errors.New("seek fallito")
    if ok, err := riavvolgi(seekFallito{r,interrotto}); !ok || !errors.Is(err, interrotto) { t.Fatal(ok, err) }
}

func TestFormati(t *testing.T) {
    for _, tc := range []struct{ x any; atteso string; valido bool }{
        {"Reti","Reti",true}, {[]byte("Go"),"Go",true}, {[]byte(nil),"",true}, {[]byte{0xff},"\xff",true},
        {nil,"",false}, {codice("X"),"",false}, {42,"",false},
    } {
        v, err := testoImportato(tc.x)
        if v != tc.atteso || (err == nil) != tc.valido { t.Fatal(tc, v, err) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Iteratori Go: primo disponibile, seconda visita e versione del linguaggio", (t) => {
  const nota = "Iteratori e range su funzioni in Go";
  const { go } = modulo(t, nota);
  go("mod", "edit", "-go=1.23");
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("mod", "edit", "-go=1.22");
  assert.throws(() => go("build", "."), e => /requires go1\.23/.test(e.stderr));
});

test("Promemoria Go: iteratori, arresto, ripetizione e chiusura del pull", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Filtrare e limitare sequenze", "catalogo", ["iter"]);
  go("mod", "edit", "-go=1.23");
  scrivi(cwd, "iteratori_test.go", String.raw`package catalogo
import ("iter"; "slices"; "testing")

type sonda struct{ avvii, offerti, chiusure int }
func (s *sonda) sorgente(valori ...int) iter.Seq[int] {
    return func(yield func(int) bool) {
        s.avvii++
        defer func(){ s.chiusure++ }()
        for _, v := range valori {
            s.offerti++
            if !yield(v) { return }
        }
    }
}

func TestFiltroELimite(t *testing.T) {
    var s sonda
    seq := primi(filtra(s.sorgente(1,2,3,4,5,6), func(x int) bool { return x%2 == 0 }), 2)
    if s != (sonda{}) { t.Fatal("esecuzione anticipata", s) }
    for passaggio := 1; passaggio <= 2; passaggio++ {
        if v := slices.Collect(seq); !slices.Equal(v, []int{2,4}) { t.Fatal(v) }
        if s != (sonda{passaggio, 4*passaggio, passaggio}) { t.Fatal("richiesta oltre il limite", s) }
    }
    var stop sonda
    for v := range primi(stop.sorgente(1,2,3), 9) {
        if v != 1 { t.Fatal(v) }
        break
    }
    if stop != (sonda{1,1,1}) { t.Fatal("break non propagato", stop) }
}

func TestLimiti(t *testing.T) {
    var s sonda
    for _, n := range []int{0,-1} {
        if v := slices.Collect(primi(s.sorgente(1), n)); len(v) != 0 || s != (sonda{}) { t.Fatal(v, s) }
    }
    if v := slices.Collect(primi(slices.Values([]int{5}), 3)); !slices.Equal(v, []int{5}) { t.Fatal(v) }
    if v := slices.Collect(filtra(slices.Values([]int{5}), func(int) bool {return false})); len(v) != 0 { t.Fatal(v) }
}

func TestConfronto(t *testing.T) {
    for _, tc := range []struct{ a,b []int; pari bool; lettiA,lettiB int }{
        {nil,nil,true,0,0}, {nil,[]int{1},false,0,1},
        {[]int{1,2},[]int{1,2},true,2,2},
        {[]int{1,2},[]int{1},false,2,1},
        {[]int{1},[]int{1,2},false,1,2},
        {[]int{1,2,3},[]int{1,9,3},false,2,2},
    } {
        var a,b sonda
        esito := stessoOrdine(a.sorgente(tc.a...), b.sorgente(tc.b...))
        if esito != tc.pari || a != (sonda{1,tc.lettiA,1}) || b != (sonda{1,tc.lettiB,1}) { t.Fatal(tc, esito, a, b) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Closure Go: copia della funzione e contatore indipendente per lotto", (t) => {
  const nota = "Funzioni come valori, callback e closure in Go";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
});

test("Promemoria Go: callback, interruzione, stato e variabili del range", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Passare callback e catturare variabili", "catalogo", ["errors", "fmt"]);
  const [visitaTitoli] = blocchiPromemoria("Leggere e scrivere testo per righe");
  scrivi(cwd, "stream.go", 'package catalogo\nimport ("bufio"; "fmt"; "io")\n' + visitaTitoli);
  scrivi(cwd, "callback_test.go", String.raw`package catalogo
import ("errors"; "slices"; "strings"; "testing")

func TestVisita(t *testing.T) {
    if visitaElenco(nil, nil) == nil { t.Fatal("manca il controllo della callback") }
    stop := errors.New("stop")
    var v []string
    registra := func(s string) error {
        v = append(v, s)
        if s == "B" { return stop }
        return nil
    }
    if err := visitaElenco(nil, registra); err != nil || len(v) != 0 { t.Fatal(err, v) }
    err := visitaElenco([]string{"A", "B", "C"}, registra)
    if err != stop || !slices.Equal(v, []string{"A","B"}) { t.Fatal(err, v) }
}

func TestLotti(t *testing.T) {
    primo := senzaDuplicati()
    if err := visitaElenco([]string{"Reti", "reti"}, primo); err != nil { t.Fatal(err) }
    if err := visitaTitoli(strings.NewReader("Reti\n"), primo); err == nil { t.Fatal("stato perso passando allo stream") }
    if err := visitaTitoli(strings.NewReader("Reti\n"), senzaDuplicati()); err != nil { t.Fatal(err) }
}`);
  // Lo stesso sorgente è compilato con due versioni del linguaggio, non con due toolchain.
  for (const [versione, prima] of [["1.22", "1: Reti"], ["1.21", "2: Go"]]) {
    go("mod", "edit", "-go=" + versione);
    scrivi(cwd, "range_test.go", `package catalogo
import "testing"
func TestRange(t *testing.T) {
    azioni := preparaEtichette([]string{"Reti", "Go"})
    if len(azioni) != 2 { t.Fatal(len(azioni)) }
    if b, a := azioni[1](), azioni[0](); b != "2: Go" || a != ${JSON.stringify(prima)} { t.Fatal(b, a) }
}`);
    if (versione === "1.22") go("vet", "./...");
    go("test", "-count=1", ".");
  }
});

test("Bufio Go: righe originali e token sullo stesso input", (t) => {
  const nota = "Leggere e scrivere righe con bufio in Go";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
});

test("Promemoria Go: bufio, confini di riga, errori della sorgente e del flush", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Leggere e scrivere testo per righe", "catalogo", ["bufio", "fmt", "io"]);
  scrivi(cwd, "righe_test.go", String.raw`package catalogo
import ("bufio"; "errors"; "io"; "slices"; "strings"; "testing"; "testing/iotest")

func TestTitoli(t *testing.T) {
    pieno := strings.Repeat("è", maxTitolo/2)
    for _, fine := range []string{"", "\n", "\r\n"} {
        var v []string
        usa := func(s string) error { v = append(v, s); return nil }
        err := visitaTitoli(strings.NewReader("\r\nGo\n" + pieno + fine), usa)
        if err != nil || !slices.Equal(v, []string{"", "Go", pieno}) { t.Fatalf("fine=%q, righe=%d, err=%v", fine, len(v), err) }
        v = nil
        err = visitaTitoli(strings.NewReader("ok\n" + pieno + "x" + fine), usa)
        if err == nil || !slices.Equal(v, []string{"ok"}) { t.Fatalf("titolo lungo: fine=%q, righe=%d, err=%v", fine, len(v), err) }
    }
    guasto := errors.New("origine interrotta")
    if err := visitaTitoli(iotest.ErrReader(guasto), func(string) error { t.Fatal("riga inattesa"); return nil }); !errors.Is(err, guasto) { t.Fatal(err) }
}

func TestOriginali(t *testing.T) {
    for _, tc := range []struct{ input string; righe []string }{
        {"", nil}, {"\n", []string{"\n"}}, {"A\r\n\nB", []string{"A\r\n", "\n", "B"}}, {"A\n", []string{"A\n"}},
    } {
        var v []string
        err := visitaOriginali(bufio.NewReader(iotest.OneByteReader(strings.NewReader(tc.input))),
            func(s string) error { v = append(v, s); return nil })
        if err != nil || !slices.Equal(v, tc.righe) { t.Fatal(v, err) }
    }
    guasto := errors.New("lettura interrotta")
    r := bufio.NewReader(io.MultiReader(strings.NewReader("ok\nparziale"), iotest.ErrReader(guasto)))
    var v []string
    err := visitaOriginali(r, func(s string) error { v = append(v, s); return nil })
    if !errors.Is(err, guasto) || !slices.Equal(v, []string{"ok\n"}) { t.Fatal(v, err) }
}

func TestStopCallback(t *testing.T) {
    stop := errors.New("titolo rifiutato")
    for _, originali := range []bool{false, true} {
        n := 0
        usa := func(string) error { n++; return stop }
        r := strings.NewReader("A\nB\n")
        var err error
        if originali { err = visitaOriginali(bufio.NewReader(r), usa) } else { err = visitaTitoli(r, usa) }
        if n != 1 || !errors.Is(err, stop) { t.Fatal(originali, n, err) }
    }
}

type dstGuasto struct{ err error }
func (d dstGuasto) Write([]byte) (int, error) { return 0, d.err }

func TestScrittura(t *testing.T) {
    var b strings.Builder
    if err := scriviElenco(&b, []string{"", "Reti"}); err != nil || b.String() != "\nReti\n" { t.Fatal(b.String(), err) }
    guasto := errors.New("scrittura interrotta")
    for _, riga := range []string{"breve", strings.Repeat("x", 1<<16)} {
        if err := scriviElenco(dstGuasto{guasto}, []string{riga}); !errors.Is(err, guasto) { t.Fatal(err) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Flussi Go: dati finali con EOF o con errore di lettura", (t) => {
  const nota = "Leggere e scrivere flussi di byte in Go";
  const { cwd, go } = modulo(t, nota);
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "flussi_test.go", String.raw`package main
import ("errors"; "io"; "strings"; "testing"; "testing/iotest")
func TestConta(t *testing.T) {
    guasto := errors.New("lettura interrotta")
    for _, tc := range []struct { src io.Reader; n int; err error }{
        {strings.NewReader(""), 0, nil},
        {iotest.OneByteReader(strings.NewReader("a\nb\nultima")), 2, nil},
        {iotest.DataErrReader(io.MultiReader(strings.NewReader("a\n"), iotest.ErrReader(guasto))), 1, guasto},
    } {
        if n, err := contaLF(tc.src); n != tc.n || !errors.Is(err, tc.err) { t.Fatal(n, err) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Promemoria Go: flussi, copie interrotte, campi fissi e limite in byte", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Copiare e leggere flussi con un limite", "catalogo", ["errors", "fmt", "io"]);
  scrivi(cwd, "ricette_test.go", String.raw`package catalogo
import ("bytes"; "errors"; "io"; "strings"; "testing"; "testing/iotest")

type destinazioneInterrotta struct{ err error }
func (d destinazioneInterrotta) Write(p []byte) (int, error) { return 2, d.err }

func TestCopia(t *testing.T) {
    var dst bytes.Buffer
    n, err := copiaCatalogo(&dst, strings.NewReader("mare"))
    if n != 4 || err != nil || dst.String() != "mare" { t.Fatal(n, err, dst.String()) }
    guasto := errors.New("scrittura interrotta")
    n, err = copiaCatalogo(destinazioneInterrotta{guasto}, strings.NewReader("mare"))
    if n != 2 || !errors.Is(err, guasto) { t.Fatal(n, err) }
}

func TestSigla(t *testing.T) {
    r := strings.NewReader("LIB1resto")
    v, err := leggiSigla(iotest.OneByteReader(r))
    if v != "LIB1" || err != nil || r.Len() != 5 { t.Fatal(v, err, r.Len()) }
    for _, tc := range []struct { input string; err error }{{"", io.EOF}, {"LI", io.ErrUnexpectedEOF}} {
        if v, err := leggiSigla(strings.NewReader(tc.input)); v != "" || err != tc.err { t.Fatal(v, err) }
    }
}

func TestDimensione(t *testing.T) {
    for _, s := range []string{"", "A", strings.Repeat("è", maxScheda/2)} {
        b, err := leggiScheda(strings.NewReader(s))
        if !bytes.Equal(b, []byte(s)) || err != nil { t.Fatal(len(b), err) }
    }
    for _, extra := range []int{1, 8} {
        r := strings.NewReader(strings.Repeat("x", maxScheda+extra))
        b, err := leggiScheda(r)
        if b != nil || !errors.Is(err, ErrSchedaTroppoGrande) || r.Len() != extra-1 { t.Fatal(len(b), err, r.Len()) }
    }
    guasto := errors.New("lettura interrotta")
    b, err := leggiScheda(io.MultiReader(strings.NewReader("parziale"), iotest.ErrReader(guasto)))
    if b != nil || !errors.Is(err, guasto) { t.Fatal(b, err) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Template HTML Go: dati con ampersand e ramo per la lista vuota", (t) => {
  const nota = "Generare HTML con i template in Go";
  const { go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "html"));
});

test("Promemoria Go: template HTML, caricamento, rendering e risposta HTTP", (t) => {
  const titolo = "Servire pagine HTML da template";
  const { cwd, go } = moduloPromemoria(t, titolo, "catalogo", ["bytes", "fmt", "html/template", "io/fs", "net/http"]);
  const modelli = blocchiPromemoria(titolo, "html");
  assert.equal(modelli.length, 1);
  scrivi(cwd, "viste/catalogo.html", modelli[0]);
  scrivi(cwd, "viste_test.go", String.raw`package catalogo
import ("errors"; "io/fs"; "net/http"; "net/http/httptest"; "os"; "testing"; "testing/fstest")

func conVista(testo string) fs.FS {
    return fstest.MapFS{"viste/catalogo.html": {Data: []byte(testo)}}
}

func TestCaricamento(t *testing.T) {
    for _, archivio := range []fs.FS{fstest.MapFS{}, conVista("{{if"), conVista("{{define \"altra\"}}x{{end}}")} {
        if _, err := caricaViste(archivio); err == nil { t.Fatal("accettato archivio non valido") }
    }
}

func TestRisposte(t *testing.T) {
    viste, err := caricaViste(os.DirFS("."))
    if err != nil { t.Fatal(err) }
    for _, tc := range []struct { dati Catalogo; html string }{
        {Catalogo{"Go & CLI", []string{"A < B"}}, "<h1>Go &amp; CLI</h1><ul><li>A &lt; B</li></ul>"},
        {Catalogo{Titolo:"Novità"}, "<h1>Novità</h1><ul><li>Catalogo vuoto</li></ul>"},
    } {
        rec := httptest.NewRecorder()
        if err := inviaCatalogo(rec, viste, tc.dati); err != nil { t.Fatal(err) }
        resp := rec.Result()
        resp.Body.Close()
        if resp.StatusCode != http.StatusOK || resp.Header.Get("Content-Type") != "text/html; charset=utf-8" ||
            rec.Body.String() != tc.html { t.Fatal(resp.StatusCode, resp.Header, rec.Body.String()) }
    }
}

func TestErroreDopoIlPrefisso(t *testing.T) {
    viste, err := caricaViste(conVista("{{define \"catalogo\"}}prefisso{{.Titlo}}{{end}}"))
    if err != nil { t.Fatal(err) }
    if body, err := renderCatalogo(viste, Catalogo{}); err == nil || len(body) != 0 { t.Fatal(string(body), err) }
    rec := httptest.NewRecorder()
    if err := inviaCatalogo(rec, viste, Catalogo{}); err == nil || rec.Code != 500 ||
        rec.Body.String() != "Pagina non disponibile\n" { t.Fatal(rec.Code, rec.Body.String(), err) }
}

type guasto struct { intestazione http.Header; err error; scritture, stati int }
func (g *guasto) Header() http.Header { return g.intestazione }
func (g *guasto) WriteHeader(int) { g.stati++ }
func (g *guasto) Write([]byte) (int,error) { g.scritture++; return 0,g.err }

func TestErroreWriter(t *testing.T) {
    viste, err := caricaViste(os.DirFS("."))
    if err != nil { t.Fatal(err) }
    g := &guasto{intestazione: http.Header{}, err: errors.New("output interrotto")}
    if err := inviaCatalogo(g, viste, Catalogo{}); !errors.Is(err, g.err) || g.scritture != 1 || g.stati != 0 {
        t.Fatal(err, g.scritture, g.stati)
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Embed Go: la risorsa resta nel binario fino alla ricompilazione", (t) => {
  const nota = "File system e risorse incorporate in Go";
  const { cwd, go, run } = modulo(t, nota);
  const [, contenuto, atteso] = blocchiDiCodice(nota, "text");
  const bin = join(cwd, process.platform === "win32" ? "scheda.exe" : "scheda");
  const altra = join(cwd, "altra");
  mkdirSync(altra);
  assert.throws(() => go("build", "-o", bin, "."), (e) => e.status > 0 && /no matching files/.test(e.stderr));
  scrivi(cwd, "schede/reti.txt", contenuto);
  go("vet", "./...");
  go("build", "-o", bin, ".");
  assert.equal(run(bin, [], altra), atteso);
  scrivi(cwd, "schede/reti.txt", "Reti: seconda edizione");
  assert.equal(run(bin, [], altra), atteso);
  go("build", "-o", bin, ".");
  assert.equal(run(bin, [], altra), "Scheda: Reti: seconda edizione");
  scrivi(cwd, "titolo_test.go", `package main
import ("io/fs"; "os"; "testing"; "testing/fstest")
func TestAltreSorgenti(t *testing.T) {
    for _, tc := range []struct { archivio fs.FS; atteso string }{
        {os.DirFS("."), "Reti: seconda edizione"},
        {fstest.MapFS{"schede/reti.txt": {Data: []byte(" In memoria ")}}, "In memoria"},
    } {
        if s, err := leggiTitolo(tc.archivio, "schede/reti.txt"); err != nil || s != tc.atteso { t.Fatal(s, err) }
    }
}`);
  go("test", "-count=1", ".");
});

test("Promemoria Go: embed, radice, elenco e file facoltativi", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Elencare e leggere risorse incorporate",
    "schede", ["embed", "errors", "io/fs", "path"]);
  for (const nome of ["reti.txt", "indice.html", "archivio/vecchia.txt", "alberi.txt"]) {
    scrivi(cwd, "schede/" + nome, nome);
  }
  writeFileSync(join(cwd, "schede/vuota.txt"), "");
  scrivi(cwd, "schede_test.go", String.raw`package schede
import ("errors"; "io/fs"; "reflect"; "testing")
type negato struct{}
func (negato) Open(p string) (fs.File, error) {
    return nil, &fs.PathError{Op: "open", Path: p, Err: fs.ErrPermission}
}
func TestElencoELettura(t *testing.T) {
    vista, err := archivioSchede()
    if err != nil { t.Fatal(err) }
    nomi, err := elencaSchede(vista)
    if err != nil || !reflect.DeepEqual(nomi, []string{"alberi.txt", "reti.txt", "vuota.txt"}) { t.Fatal(nomi, err) }
    for _, tc := range []struct { nome, dati string; presente bool }{
        {"reti.txt", "reti.txt\n", true}, {"vuota.txt", "", true},
        {"novita.txt", "", false}, {"schede/reti.txt", "", false},
    } {
        dati, presente, err := leggiFacoltativo(vista, tc.nome)
        if string(dati) != tc.dati || presente != tc.presente || err != nil { t.Fatal(tc.nome, presente, err) }
    }
    if _, ok, err := leggiFacoltativo(negato{}, "novita.txt"); ok || !errors.Is(err, fs.ErrPermission) { t.Fatal(ok, err) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Slog Go: risultato su stdout e due eventi JSON su stderr", (t) => {
  const titolo = "Log strutturati con slog in Go";
  const { cwd, go } = modulo(t, titolo);
  const [stdout, stderr] = blocchiDiCodice(titolo, "text");
  const bin = join(cwd, process.platform === "win32" ? "catalogo.exe" : "catalogo");
  go("vet", "./...");
  go("build", "-o", bin, ".");
  const p = spawnSync(bin, [], { cwd, encoding: "utf8", timeout: 10000 });
  assert.ifError(p.error);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stdout.trim(), stdout);
  assert.deepEqual(eventiSlog(p.stderr), stderr.split("\n").map((riga) => JSON.parse(riga)));
});

test("Promemoria Go: slog, soglia dinamica, gruppi e campi della sorgente", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Configurare e usare slog", "main", ["io", "log/slog"]);
  scrivi(cwd, "main.go", `package main
import ("log/slog"; "os")
func main() {
    base, soglia := nuovoLogger(os.Stdout)
    lotto := loggerLotto(base, "L17")
    lotto.Debug("nascosto prima")
    soglia.Set(slog.LevelDebug)
    lotto.Debug("dettaglio", slog.Int("riga", 2))
    soglia.Set(slog.LevelInfo)
    lotto.Debug("nascosto dopo")
    lotto.Info("fine", slog.Int("record", 8))
    base.Warn("sorgente", slog.Any("sorgente", Sorgente{Nome: "catalogo", Token: "TOKEN-DI-TEST"}))
}`);
  go("vet", "./...");
  const out = go("run", ".");
  assert.ok(!out.includes("TOKEN-DI-TEST"));
  assert.deepEqual(eventiSlog(out), [
    { level: "DEBUG", msg: "dettaglio", lotto: "L17", importazione: { riga: 2 } },
    { level: "INFO", msg: "fine", lotto: "L17", importazione: { record: 8 } },
    { level: "WARN", msg: "sorgente", sorgente: { nome: "catalogo" } },
  ]);
});

test("CSV Go: tre righe fisiche producono i due record documentati", (t) => {
  const titolo = "Record CSV e flussi di dati in Go";
  const { go } = modulo(t, titolo);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(titolo, "text"));
});

test("Promemoria Go: CSV, intestazione, lettura progressiva ed errori di flush", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Importare ed esportare CSV", "catalogo",
    ["encoding/csv", "fmt", "io", "strconv"]);
  scrivi(cwd, "catalogo_test.go", String.raw`package catalogo
import ("encoding/csv"; "errors"; "io"; "reflect"; "strconv"; "strings"; "testing")

const header = "titolo;copie\n"

func raccogli(s string) ([]VoceCSV, error) {
    var voci []VoceCSV
    err := importaCSV(strings.NewReader(s), func(v VoceCSV) error { voci = append(voci, v); return nil })
    return voci, err
}

func TestScambio(t *testing.T) {
    testo := "titolo;copie\r\n\"Reti; LAN\";2\r\n\"Go \"\"pratico\"\"\r\nvol. 2\";65535\r\n"
    attese := []VoceCSV{{"Reti; LAN", 2}, {"Go \"pratico\"\nvol. 2", 65535}}
    voci, err := raccogli(testo)
    if err != nil || !reflect.DeepEqual(voci, attese) { t.Fatal(voci, err) }
    var out strings.Builder
    if err := esportaCSV(&out, attese); err != nil { t.Fatal(err) }
    if out.String() != strings.ReplaceAll(testo, "\r\n", "\n") { t.Fatal(out.String()) }
    if rilette, err := raccogli(out.String()); err != nil || !reflect.DeepEqual(rilette, attese) { t.Fatal(rilette, err) }
    out.Reset()
    if err := esportaCSV(&out, nil); err != nil || out.String() != header { t.Fatal(out.String(), err) }
    if voci, err := raccogli(header); err != nil || len(voci) != 0 { t.Fatal(voci, err) }
}

func TestRifiuti(t *testing.T) {
    for _, s := range []string{"", "copie;titolo\n", "titolo,copie\n"} {
        if voci, err := raccogli(s); err == nil || len(voci) != 0 { t.Fatal(s, voci, err) }
    }
    for _, tc := range []struct { dati string; causa error }{
        {"B;1;2\n", csv.ErrFieldCount}, {"\"aperto;2", csv.ErrQuote},
        {"B;molte\n", strconv.ErrSyntax}, {"\"più\nrighe\";65536\n", strconv.ErrRange},
    } {
        voci, err := raccogli(header + "A;0\n" + tc.dati + "C;3\n")
        if !errors.Is(err, tc.causa) || !reflect.DeepEqual(voci, []VoceCSV{{"A", 0}}) { t.Fatal(voci, err) }
        if tc.causa == strconv.ErrRange && !strings.Contains(err.Error(), "riga 4:") { t.Fatal(err) }
    }
    n := 0
    err := importaCSV(strings.NewReader(header + "A;1\nB;2\n"), func(VoceCSV) error { n++; return io.EOF })
    if !errors.Is(err, io.EOF) || n != 1 { t.Fatal(n, err) }
}

type uscitaGuasta struct { err error }
func (u uscitaGuasta) Write([]byte) (int, error) { return 0, u.err }

func TestErroreFlush(t *testing.T) {
    guasto := errors.New("scrittura fallita")
    if err := esportaCSV(uscitaGuasta{guasto}, nil); !errors.Is(err, guasto) { t.Fatal(err) }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Tempo Go: il giorno civile e le 24 ore producono le due scadenze documentate", (t) => {
  const titolo = "Istanti, durate e fusi orari in Go";
  const { go } = modulo(t, titolo);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(titolo, "text"));
});

test("Promemoria Go: tempo, UTC, limiti del giorno locale e timeout", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Timestamp, giorni locali e timeout", "catalogo", ["time", "fmt"]);
  scrivi(cwd, "tempo_test.go", `package catalogo
import ("testing"; "time"; _ "time/tzdata")

func TestTimestamp(t *testing.T) {
    for s, atteso := range map[string]string{
        "2024-03-31T12:00:00+02:00": "2024-03-31T10:00:00Z",
        "2024-01-01T00:05:00.123456789+01:00": "2023-12-31T23:05:00.123456789Z",
        "2024-01-01T00:00:00.120Z": "2024-01-01T00:00:00.12Z",
    } {
        got, err := timestampUTC(s)
        if err != nil || got != atteso { t.Fatalf("%q: %q, %v", s, got, err) }
    }
    for _, s := range []string{"2024-03-31T12:00:00", "2024-02-30T12:00:00Z"} {
        if _, err := timestampUTC(s); err == nil { t.Fatalf("accettato %q", s) }
    }
}
func TestCalendario(t *testing.T) {
    roma, err := time.LoadLocation("Europe/Rome")
    if err != nil { t.Fatal(err) }
    for _, tc := range []struct { data, inizio, fine string; ore time.Duration }{
        {"2024-03-31", "2024-03-30T23:00:00Z", "2024-03-31T22:00:00Z", 23},
        {"2024-10-27", "2024-10-26T22:00:00Z", "2024-10-27T23:00:00Z", 25},
        {"2024-02-29", "2024-02-28T23:00:00Z", "2024-02-29T23:00:00Z", 24},
    } {
        da, a, err := limitiGiorno(tc.data, roma)
        if err != nil || da.UTC().Format(time.RFC3339) != tc.inizio ||
            a.UTC().Format(time.RFC3339) != tc.fine || a.Sub(da) != tc.ore*time.Hour {
            t.Fatal(tc.data, da, a, err)
        }
    }
    if _, _, err := limitiGiorno("2023-02-29", roma); err == nil { t.Fatal("data impossibile") }
    if _, _, err := limitiGiorno("2024-02-29", nil); err == nil { t.Fatal("sede mancante") }
}
func TestTimeout(t *testing.T) {
    for s, atteso := range map[string]time.Duration{"250ms": 250*time.Millisecond, "1m30s": 90*time.Second} {
        if d, err := timeoutPositivo(s); err != nil || d != atteso { t.Fatal(s, d, err) }
    }
    for _, s := range []string{"250", "0", "-1s", "1d", ""} {
        if _, err := timeoutPositivo(s); err == nil { t.Fatalf("accettato %q", s) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Promemoria Go: dati, conversioni decimali e cause dei rifiuti", (t) => {
  provaPromemoria(t, "Convertire interi e testo", ["errors", "fmt", "strconv"],
    (parser, esito, formato) => `
${parser}
func main() {
    for _, input := range []string{"0", "010", "65535", "65536", "-1", "+3", " 2", "0x10", ""} {
        ${esito}
    }
    ${formato}
}`, ["0", "10", "65535", "quantità fuori intervallo", ...Array(5).fill("formato non valido"),
      "10", "-12"].join("\n"));
});

test("Promemoria Go: dati, copia ordinata, stabilità e inserimento binario", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Ordinare e cercare in una slice", "catalogo", ["cmp", "slices"]);
  scrivi(cwd, "ordina_test.go", `package catalogo
import ("slices"; "strconv"; "testing")

func TestCopia(t *testing.T) {
    in := []string{"Reti", "Dati"}
    out := titoliOrdinati(in)
    if !slices.Equal(out, []string{"Dati", "Reti"}) { t.Fatal(out) }
    out[0] = "Alberi"
    if !slices.Equal(in, []string{"Reti", "Dati"}) { t.Fatal(in) }
}

func TestStabile(t *testing.T) {
    var scorte []Scorta
    for i := 0; i < 36; i++ { scorte = append(scorte, Scorta{strconv.Itoa(i), i % 3}) }
    ordinaPerCopie(scorte)
    for i, s := range scorte {
        quantita := 2 - i/12
        if s.Copie != quantita || s.Titolo != strconv.Itoa(quantita + 3*(i%12)) {
            t.Fatalf("scorta in posizione %d: %+v", i, s)
        }
    }
}

func TestInserimento(t *testing.T) {
    for _, tc := range []struct { in []string; titolo string; atteso []string }{
        {nil, "Go", []string{"Go"}},
        {[]string{"B","D"}, "A", []string{"A","B","D"}},
        {[]string{"B","D"}, "C", []string{"B","C","D"}},
        {[]string{"B","D"}, "E", []string{"B","D","E"}},
        {[]string{"B","B","D"}, "B", []string{"B","B","D"}},
    } {
        if out := inserisciSeAssente(tc.in, tc.titolo); !slices.Equal(out, tc.atteso) {
            t.Fatalf("titolo %q: %v, atteso %v", tc.titolo, out, tc.atteso)
        }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
});

test("Promemoria Go: scrivere test tabellari che riconoscono la causa", (t) => {
  const nota = "Scrivere test tabellari";
  const { cwd, go } = moduloPromemoria(t, "Chiudere le risorse con defer", "risorse",
    ["errors", "fmt", "io", "io/fs"]);
  const [tabella] = blocchiPromemoria(nota);
  scrivi(cwd, "concatena_test.go", tabella);
  go("vet", "./...");
  const tutti = go("test", "-v", ".");
  for (const nome of ["nessun_file", "ordine", "manca_il_secondo"]) {
    assert.ok(tutti.includes("--- PASS: TestConcatena/" + nome));
  }
  const [riga] = blocchiPromemoria(nota, "sh");
  const comando = comandoGo(riga).map((a) => a.replace(/^'([^']*)'$/, "$1"));
  const uno = go(...comando);
  assert.match(uno, /--- PASS: TestConcatena\/manca_il_secondo /);
  assert.doesNotMatch(uno, /TestConcatena\/(ordine|nessun_file)/);
  const src = readFileSync(join(cwd, "ricette.go"), "utf8");
  scrivi(cwd, "ricette.go", src.replace("copia di %q: %w", "copia di %q: %v"));
  assert.throws(() => go(...comando),
    (e) => e.status === 1 && e.stdout.includes("--- FAIL: TestConcatena/manca_il_secondo"));
});

test("Promemoria Go: scrivere test del contratto HTTP senza listener", (t) => {
  const { cwd, go } = ambiente(t);
  const [router] = blocchiDiCodice("Servizi HTTP e JSON in Go", "go");
  const snippet = blocchiPromemoria("Testare un handler HTTP");
  assert.equal(snippet.length, 3);
  go("mod", "init", "example.org/catalogo");
  scrivi(cwd, "catalogo.go", router);
  scrivi(cwd, "rotte_test.go", snippet.join("\n\n"));
  go("vet", "./...");
  const ok = go("test", "-v", ".");
  for (const nome of ["TestSchedaHTTP", "TestErroriHTTP/GET/libri/0", "TestErroriHTTP/POST/libri/42"]) {
    assert.ok(ok.includes("--- PASS: " + nome));
  }
  for (const [prima, dopo, fallimento] of [
    ['json:"titolo"', 'json:"nome"', "TestSchedaHTTP"],
    ['"GET /libri/{id}"', '"/libri/{id}"', "TestErroriHTTP/POST/libri/42"],
  ]) {
    scrivi(cwd, "catalogo.go", router.replace(prima, dopo));
    assert.throws(() => go("test", "-v", "."),
      (e) => e.status === 1 && e.stdout.includes("--- FAIL: " + fallimento));
  }
});

test("Promemoria Go: organizzazione, chiusura per iterazione e risultati di Close", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Chiudere le risorse con defer", "risorse",
    ["errors", "fmt", "io", "io/fs"]);
  scrivi(cwd, "risorse_test.go", `package risorse
import ("errors"; "io/fs"; "strings"; "testing"; "testing/fstest")

type archivio struct { fs.FS; aperti, picco, chiusi int }
type ingresso struct { fs.File; a *archivio }
func (a *archivio) Open(nome string) (fs.File, error) {
    f, err := a.FS.Open(nome)
    if err != nil { return nil, err }
    a.aperti++
    if a.aperti > a.picco { a.picco = a.aperti }
    return &ingresso{f, a}, nil
}
func (f *ingresso) Close() error { f.a.chiusi++; f.a.aperti--; return f.File.Close() }

type uscita struct { scrittura, chiusura error; chiusa int }
func (u *uscita) Write(p []byte) (int, error) {
    if u.scrittura != nil { return 0, u.scrittura }; return len(p), nil
}
func (u *uscita) Close() error { u.chiusa++; return u.chiusura }

func TestConcatena(t *testing.T) {
    a := &archivio{FS: fstest.MapFS{"a": {Data: []byte("A")}, "b": {Data: []byte("B")}}}
    var out strings.Builder
    if err := concatena(a, []string{"a", "b"}, &out); err != nil || out.String() != "AB" ||
        a.aperti != 0 || a.picco != 1 || a.chiusi != 2 { t.Fatal(err, out.String(), a) }
    out.Reset()
    if err := concatena(a, []string{"a", "manca", "b"}, &out); !errors.Is(err, fs.ErrNotExist) ||
        out.String() != "A" || a.chiusi != 3 || a.aperti != 0 { t.Fatal(err, out.String(), a) }
    guasto := errors.New("scrittura")
    dst := &uscita{scrittura: guasto}
    if err := concatena(a, []string{"a","b"}, dst); !errors.Is(err, guasto) ||
        a.chiusi != 4 || a.aperti != 0 || dst.chiusa != 0 { t.Fatal(err, a, dst) }
}
func TestCopiaEChiudi(t *testing.T) {
    ew, ec := errors.New("scrittura"), errors.New("chiusura")
    for _, scrittura := range []error{nil, ew} {
        for _, chiusura := range []error{nil, ec} {
            dst := &uscita{scrittura: scrittura, chiusura: chiusura}
            err := copiaEChiudi(dst, strings.NewReader("Reti"))
            if dst.chiusa != 1 || errors.Is(err, ew) != (scrittura != nil) ||
                errors.Is(err, ec) != (chiusura != nil) || (err == nil) != (scrittura == nil && chiusura == nil) {
                t.Fatal(scrittura, chiusura, err, dst.chiusa)
            }
        }
    }
}`);
  go("vet", "./...");
  go("test", ".");
});

test("Promemoria Go: organizzazione, import privato e condiviso fra comandi", (t) => {
  const nota = "Importare package internal";
  const { cwd, go } = ambiente(t);
  const sorgenti = blocchiPromemoria(nota, "go");
  const comandi = blocchiPromemoria(nota, "sh").map(comandoGo);
  assert.equal(sorgenti.length, 2);
  assert.equal(comandi.length, 2);
  const [lib, main] = sorgenti, [esegui, compila] = comandi;
  go("mod", "init", "example.org/catalogo");
  scrivi(cwd, "cmd/importa/internal/righe/campi.go", lib);
  scrivi(cwd, "cmd/importa/main.go", main);
  assert.equal(go(...esegui), "Reti");
  scrivi(cwd, "cmd/esporta/main.go", main);
  assert.throws(() => go(...compila), (e) => e.status > 0 && /use of internal package .* not allowed/.test(e.stderr));
  mkdirSync(join(cwd, "internal/righe"), { recursive: true });
  renameSync(join(cwd, "cmd/importa/internal/righe/campi.go"), join(cwd, "internal/righe/campi.go"));
  const condiviso = main.replace("/cmd/importa/internal/righe", "/internal/righe");
  for (const cmd of ["importa", "esporta"]) scrivi(cwd, "cmd/" + cmd + "/main.go", condiviso);
  go(...compila);
  for (const cmd of ["importa", "esporta"]) assert.equal(go("run", "./cmd/" + cmd), "Reti");
});

test("Promemoria Go: astrazioni, inferenza e vincoli dei tre generici", (t) => {
  const { cwd, go } = ambiente(t);
  const snippet = blocchiPromemoria("Generici e vincoli");
  assert.equal(snippet.length, 3);
  go("mod", "init", "example.org/generici");
  scrivi(cwd, "generici.go", "package generici\n" + snippet.join("\n\n"));
  scrivi(cwd, "generici_test.go", `package generici
import ("reflect"; "testing")
func TestContratti(t *testing.T) {
    if n, ok := Primo[int](nil); n != 0 || ok { t.Fatal(n, ok) }
    if n, ok := Primo([]int{0}); n != 0 || !ok { t.Fatal(n, ok) }
    if s, ok := Primo([][]byte{{1}}); !ok || s[0] != 1 { t.Fatal(s, ok) }
    in := []string{"B", "A", "B"}
    if got := Unici(in); !reflect.DeepEqual(got, []string{"B","A"}) { t.Fatal(got) }
    if !reflect.DeepEqual(in, []string{"B","A","B"}) { t.Fatal(in) }
    type Punti int
    var p Punti = Somma([]Punti{2, 3})
    if p != 5 || Somma([]int64{-1, 1}) != 0 { t.Fatal(p) }
}`);
  go("vet", "./...");
  go("test", ".");
  for (const [call, errore] of [
    ["Unici([][]byte{{1}})", /comparable/],
    ["Somma([]float64{1})", /float64/],
  ]) {
    scrivi(cwd, "invalido.go", "package generici\nvar _ = " + call);
    assert.throws(() => go("build", "."), (e) => e.status > 0 && errore.test(e.stderr));
  }
});

test("Promemoria Go: astrazioni, mutex e copie indipendenti della mappa", (t) => {
  provaPromemoria(t, "Mutex e stato condiviso", ["fmt", "sync"], (tipo, snapshot, uso) => `
${tipo}
${snapshot}
func main() {
    ${uso}
    var letture sync.WaitGroup
    for i := 0; i < 8; i++ {
        letture.Add(1)
        go func() {
            defer letture.Done()
            for j := 0; j < 64; j++ {
                c.Incrementa("visite")
                copia := c.Snapshot()
                copia["visite"] = -1
            }
        }()
    }
    letture.Wait()
    fmt.Println(c.Snapshot()["visite"], c.Snapshot()["letti"])
}`, "3\n512 3", { concorrente: true });
});

test("Promemoria Go: un risultato, un flusso chiuso e un invio interrotto", (t) => {
  provaPromemoria(t, "Goroutine e canali", ["fmt", "strings"], (uno, tutti, invia) => `
${invia}
func main() {
    ${uno}
    ${tutti}
    uscita := make(chan string, 1)
    stop := make(chan struct{})
    fmt.Println(invia(uscita, stop, "Go"), <-uscita)
    close(stop)
    fmt.Println(invia(make(chan string), stop, "non letto"))
}`, "Reti\nReti\nSistemi\ntrue Go\nfalse", { concorrente: true });
});

test("Promemoria Go: consegna, scadenza, annullamento ereditato e risposta", (t) => {
  provaPromemoria(t, "Cancellazione e timeout", ["context", "errors", "fmt", "time"],
    (inoltra, entro, annullamento) => `
${inoltra}
${entro}
func main() {
    c := make(chan string, 1)
    err := inoltraEntro(context.Background(), time.Hour, c, "Consegnato")
    fmt.Println(err, <-c)
    err = inoltraEntro(context.Background(), 0, nil, "Scaduto")
    fmt.Println(errors.Is(err, context.DeadlineExceeded))
    padre, fine := context.WithCancel(context.Background())
    fine()
    err = inoltraEntro(padre, time.Hour, nil, "Annullato")
    fmt.Println(errors.Is(err, context.Canceled))
    ${annullamento}
}`, "<nil> Consegnato\ntrue\ntrue\ntrue", { concorrente: true });
});

test("Promemoria Go: comandi di test applicati al package dei ripiani", async (t) => {
  const { tree } = parseNote("Programmazione/Go/Promemoria/Pagine/Go - Comandi di test.md");
  const comandi = tree.children.filter((n) => n.type === "code" && n.lang === "sh")
    .map((n) => comandoGo(n.value).map((arg) => arg.replace(/^'([^']*)'$/, "$1")));
  assert.equal(comandi.length, 7);
  const { go } = progetto(t, "Test tabellari, esempi e fuzzing in Go",
    ["ripiano.go", "ripiano_test.go"], { GOMAXPROCS: "2" });
  const [suite, nuovaEsecuzione, singolo, copertura, lettura, race, fuzz] = comandi;
  assert.match(go(...suite), /ok\s+example.org\/catalogo/);
  assert.doesNotMatch(go(...nuovaEsecuzione), /\(cached\)/);
  const output = go(...singolo);
  assert.match(output, /PASS: TestLeggiRipiano\/massimo/);
  assert.doesNotMatch(output, /PASS: TestLeggiRipiano\/minimo/);
  assert.match(go(...copertura), /coverage:/);
  assert.match(go(...lettura), /LeggiRipiano/);
  await t.test("race detector", { skip: process.env.APPUNTI_GO_RACE !== "1" }, () => {
    assert.match(go(...race), /ok\s+example.org\/catalogo/);
  });
  assert.match(go(...fuzz), /PASS/);
});

test("Promemoria Go: dichiarazioni, ciclo e valore vuoto presente", (t) => {
  provaPromemoria(t, "Sintassi e funzioni", ["fmt"], (dichiarazioni, ciclo, primo) => `
${primo}
func main() {
    ${dichiarazioni}
    ${ciclo}
    for _, titoli := range [][]string{nil, {""}, {"Reti"}} {
        s, ok := primo(titoli)
        fmt.Printf("%q %t\\n", s, ok)
    }
}`, '1\n5\n"" false\n"" true\n"Reti" true');
});

test("Promemoria Go: append, copia della slice e presenza nella mappa", (t) => {
  provaPromemoria(t, "Slice e mappe", ["fmt", "slices"], (aggiungi, copia, mappa) => `
func main() {
    ${aggiungi}
    fmt.Println(titoli)
    ${copia}
    fmt.Println(originale, copia)
    ${mappa}
}`, "[Reti Sistemi Go SQL]\n[10 20 30] [99 20]\n0 true\n0 false");
});

test("Promemoria Go: separatore, offset UTF-8 e byte non validi", (t) => {
  provaPromemoria(t, "Stringhe e UTF-8", ["fmt", "strings", "unicode/utf8"], (coppia, rune, valida) => `
func main() {
    ${coppia}
    ${rune}
    ${valida}
}`, "titolo Reti=LAN true\n3 2\n0:è\n2:A\nfalse");
});

test("Embedding Go: metodi promossi, campo con nome e selettore ambiguo", (t) => {
  const nota = "Embedding e composizione di struct in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  const tipi = `package main
import ("bytes"; "io")
type Primario struct{ bytes.Buffer }
type Secondario struct{ bytes.Buffer }
type Due struct{ Primario; Secondario }
type Indiretto struct{ *bytes.Buffer }
var _ io.Writer = Indiretto{}
func scegli(d *Due) { d.Primario.Reset() }
`;
  scrivi(cwd, "contratti.go", tipi);
  go("build", ".");
  for (const [codice, motivo] of [
    ["var _ io.Writer = Bozza{}", /pointer receiver/],
    ["func azzera(m *Messaggio) { m.Reset() }", /m\.Reset undefined/],
    ["func azzera(d *Due) { d.Reset() }", /ambiguous selector d\.Reset/],
  ]) {
    scrivi(cwd, "contratti.go", tipi + codice);
    assert.throws(() => go("build", "."), (e) => e.status > 0 && motivo.test(e.stderr));
  }
});

test("Composizione interfacce Go: canale diviso, errori di I/O e firme sovrapposte", (t) => {
  const nota = "Composizione di interfacce in Go";
  const { cwd, go } = modulo(t, nota);
  const memo = blocchiPromemoria("Testare un canale con ingresso e uscita separati");
  assert.equal(memo.length, 1);
  scrivi(cwd, "canale_test.go", memo[0]);
  scrivi(cwd, "errori_test.go", `package main
import ("bytes"; "errors"; "io"; "strings"; "testing")

type scritturaParziale struct{ ricevuti bytes.Buffer }
func (w *scritturaParziale) Write(p []byte) (int, error) {
    n, _ := w.ricevuti.Write(p[:min(2, len(p))])
    return n, io.ErrClosedPipe
}

func TestInputRifiutato(t *testing.T) {
    for _, c := range []struct{ input string; causa error }{
        {"", io.EOF}, {"PI", io.ErrUnexpectedEOF}, {"STOP", nil},
    } {
        var out bytes.Buffer
        err := rispondi(canaleTest{strings.NewReader(c.input), &out})
        if err == nil || (c.causa != nil && !errors.Is(err, c.causa)) || out.Len() != 0 {
            t.Fatalf("input %q: errore %v, output %q", c.input, err, out.String())
        }
    }
}

func TestScritturaParziale(t *testing.T) {
    var w scritturaParziale
    err := rispondi(canaleTest{strings.NewReader("PING"), &w})
    if !errors.Is(err, io.ErrClosedPipe) || w.ricevuti.String() != "PO" {
        t.Fatalf("errore %v, byte scritti %q", err, w.ricevuti.String())
    }
}
`);
  const tipi = `package main
import "io"
type completo interface{ io.ReadCloser; io.WriteCloser }
func comeRWC(v completo) io.ReadWriteCloser { return v }
`;
  scrivi(cwd, "contratti.go", tipi);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  go("test", "-count=1", ".");
  for (const [codice, motivo] of [
    ["func solaLettura(r io.Reader) error { return rispondi(r) }", /missing method Write/],
    ["type invalida interface{ io.Closer; interface{ Close() } }", /duplicate method Close/],
  ]) {
    scrivi(cwd, "contratti.go", tipi + codice);
    assert.throws(() => go("build", "."), (e) => e.status > 0 && motivo.test(e.stderr));
  }
});

test("Promemoria Go: il receiver aggiorna l'originale anche via interfaccia", (t) => {
  provaPromemoria(t, "Struct, metodi e interfacce", ["fmt"], (tipo, interfaccia, usa) => `
${tipo}
${interfaccia}
func main() {
    ${usa}
    fmt.Println(p.Presta(), s.Copie)
}`, "true\n0\ntrue 1\nfalse 0");
});

test("Promemoria Go: successo, errore avvolto e causa non riconosciuta", (t) => {
  provaPromemoria(t, "Gestione degli errori", ["errors", "fmt", "io/fs", "testing/fstest"], (leggi, causa, dettaglio) => `
${leggi}
func descrivi(err error) {
    ${causa}
    ${dettaglio}
}
func main() {
    file := fstest.MapFS{"reti": {Data: []byte("Reti")}}
    for _, nome := range []string{"reti", "assente"} {
        _, err := leggiScheda(file, nome)
        descrivi(err)
    }
    descrivi(errors.New("guasto"))
}`, "letta\nscheda assente\nassente\nlettura fallita: guasto");
});

function progetto(t, nota, file, env) {
  const ambienteGo = ambiente(t, env);
  const sorgenti = blocchiDiCodice(nota, "go");
  assert.equal(sorgenti.length, file.length);
  ambienteGo.go("mod", "init", "example.org/catalogo");
  file.forEach((nome, i) => scrivi(ambienteGo.cwd, nome, sorgenti[i]));
  return ambienteGo;
}

function moduloPromemoria(t, titolo, pacchetto, importa, env) {
  const prova = ambiente(t, env);
  const blocchi = blocchiPromemoria(titolo);
  assert.equal(blocchi.length, 3);
  prova.go("mod", "init", "example.org/promemoria");
  const imports = importa.map((s) => JSON.stringify(s)).join("\n");
  scrivi(prova.cwd, "ricette.go", `package ${pacchetto}\nimport (\n${imports}\n)\n${blocchi.join("\n\n")}`);
  return prova;
}

test("Promemoria Go: applicazioni CLI, stream e stato del binario", (t) => {
  const titolo = "Flag e stream della CLI";
  const { cwd, go, run } = moduloPromemoria(t, titolo, "main",
    ["bufio", "errors", "flag", "fmt", "io", "os", "strings"]);
  const bin = join(cwd, process.platform === "win32" ? "conta.exe" : "conta");
  go("build", "-o", bin, ".");
  for (const [args, input, stato, risultato, diag] of [
    [["-prefisso", "R"], "Reti\nSistemi\nRust\n", 0, "2", /^$/],
    [[], "", 0, "0", /^$/], [["-h"], "", 0, "", /prefisso/],
    [["titolo"], "", 2, "", /stdin/], [["-altro"], "", 2, "", /altro/],
    [[], "X".repeat(100000), 1, "", /./],
  ]) {
    const r = spawnSync(bin, args, { cwd, input, encoding: "utf8", timeout: 10000 });
    assert.ifError(r.error);
    assert.equal(r.status, stato);
    assert.equal(r.stdout.trim(), risultato);
    assert.match(r.stderr.trim(), diag);
  }
  const esempio = '"Reti", "Sistemi", "Rust" | go run . -prefisso R';
  assert.deepEqual(blocchiPromemoria(titolo, "powershell"), [esempio]);
  if (process.platform === "win32") {
    const comando = "$ErrorActionPreference='Stop'\n" +
      "if ($env:APPUNTI_GO_BIN) { $env:Path = (Split-Path -LiteralPath $env:APPUNTI_GO_BIN) + ';' + $env:Path }\n" +
      esempio + "\nexit $LASTEXITCODE";
    assert.equal(run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", comando]), "2");
  }
});

test("Promemoria Go: applicazioni HTTP, stato, JSON, corpo e cancellazione", (t) => {
  const { cwd, go } = moduloPromemoria(t, "Richieste HTTP e risposte JSON", "catalogo",
    ["context", "encoding/json", "fmt", "net/http", "strings"]);
  scrivi(cwd, "http_test.go", `package catalogo
import ("context"; "encoding/json"; "errors"; "io"; "net/http"; "net/http/httptest"; "strings"; "testing")
type trasporto func(*http.Request) (*http.Response, error)
func (f trasporto) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
type osservato struct { io.ReadCloser; chiuso bool }
func (c *osservato) Close() error { c.chiuso = true; return c.ReadCloser.Close() }
func TestRisposte(t *testing.T) {
    var corpo *osservato
    c := &http.Client{Transport: trasporto(func(r *http.Request)(*http.Response, error) {
        if r.Method != "GET" { t.Fatal(r.Method) }
        if err := r.Context().Err(); err != nil { return nil, err }
        w := httptest.NewRecorder()
        switch r.URL.Path {
        case "/ok":
            if err := scriviScheda(w, Scheda{Titolo: "Reti"}); err != nil { t.Fatal(err) }
            var campi map[string]string
            if err := json.Unmarshal(w.Body.Bytes(), &campi); err != nil { t.Fatal(err) }
            if w.Header().Get("Content-Type") != "application/json" || campi["titolo"] != "Reti" { t.Fatal(w.Header(), campi) }
        case "/vuoto": io.WriteString(w, "{}")
        case "/rotto": io.WriteString(w, "{")
        default: http.NotFound(w, r)
        }
        resp := w.Result(); corpo = &osservato{ReadCloser: resp.Body}; resp.Body = corpo
        return resp, nil
    })}
    for _, caso := range []struct{ path, titolo, msg string }{
        {"/ok", "Reti", ""}, {"/vuoto", "", "senza titolo"}, {"/rotto", "", "scheda JSON"}, {"/assente", "", "HTTP 404"},
    } {
        s, err := carica(context.Background(), c, "http://example.test"+caso.path)
        if s.Titolo != caso.titolo || (caso.msg == "") != (err == nil) || err != nil && !strings.Contains(err.Error(), caso.msg) { t.Fatal(caso, s, err) }
        if !corpo.chiuso { t.Fatal("corpo non chiuso", caso) }
    }
    ctx, annulla := context.WithCancel(context.Background()); annulla()
    if _, err := carica(ctx, c, "http://example.test/ok"); !errors.Is(err, context.Canceled) { t.Fatal(err) }
}`);
  go("test", "-count=1", ".");
});

test("Promemoria Go: applicazioni SQL, letture, commit e rollback", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver esterno",
}, (t) => {
  const { cwd, go } = moduloPromemoria(t, "Query SQL e transazioni", "catalogo", ["context", "database/sql"],
    { GOPROXY: process.env.GOPROXY || "https://proxy.golang.org" });
  const [dipendenza] = blocchiDiCodice("Pool SQL e transazioni in Go", "sh").map(comandoGo);
  go(...dipendenza);
  scrivi(cwd, "sql_test.go", `package catalogo
import ("context"; "database/sql"; "errors"; "path/filepath"; "slices"; "testing"; _ "modernc.org/sqlite")
func TestRicetteSQL(t *testing.T) {
    db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "libri.db"))
    if err != nil { t.Fatal(err) }; defer db.Close()
    db.SetMaxOpenConns(1)
    ctx := context.Background()
    if _, err := db.Exec("CREATE TABLE libri (isbn TEXT PRIMARY KEY, copie INTEGER NOT NULL)"); err != nil { t.Fatal(err) }
    if _, err := db.Exec("INSERT INTO libri VALUES (?, 0), ('B', 3), ('A', 2)", "D'1"); err != nil { t.Fatal(err) }
    if n, err := copieDi(ctx, db, "D'1"); err != nil || n != 0 { t.Fatal(n, err) }
    if _, err := copieDi(ctx, db, "manca"); !errors.Is(err, sql.ErrNoRows) { t.Fatal(err) }
    codici, err := disponibili(ctx, db)
    if err != nil || !slices.Equal(codici, []string{"A","B"}) { t.Fatal(codici, err) }
    cambia := func(duplicato bool) error {
        return inTransazione(ctx, db, func(tx *sql.Tx) error {
            if _, err := tx.ExecContext(ctx, "UPDATE libri SET copie = copie + 1 WHERE isbn = ?", "A"); err != nil { return err }
            if duplicato {
                _, err := tx.ExecContext(ctx, "INSERT INTO libri VALUES (?, 1)", "A"); return err
            }
            return nil
        })
    }
    if err := cambia(false); err != nil { t.Fatal(err) }
    if err := cambia(true); err == nil { t.Fatal("duplicato accettato") }
    if n, err := copieDi(ctx, db, "A"); n != 3 || err != nil { t.Fatal(n, err) }
}`);
  go("test", "-count=1", "-timeout=20s", ".");
});

test("CLI: stream e codici di uscita del binario", (t) => {
  const nota = "CLI con flag, stream e codici di uscita in Go";
  const { cwd, go } = progetto(t, nota, ["main.go"]);
  const bin = join(cwd, process.platform === "win32" ? "titoli.exe" : "titoli");
  go("build", "-o", bin, ".");
  function prova(args, input, codice, atteso, diagnostica) {
    const r = spawnSync(bin, args, { cwd, input, encoding: "utf8", timeout: 10000 });
    assert.ifError(r.error);
    assert.equal(r.status, codice);
    assert.equal(r.stdout.trimEnd(), atteso);
    assert.match(r.stderr.trim(), diagnostica);
  }
  prova(["-numeri", "R"], "Reti\nSistemi\nRust\n", 0, esempio(nota, "text"), /^$/);
  prova(["Z"], "Reti\n", 0, "", /^$/);
  prova(["--", "-R"], "-Reti\n", 0, "-Reti", /^$/);
  prova(["-h"], "", 0, "", /numeri/);
  prova(["R", "-numeri"], "", 2, "", /uso:/);
  prova(["-inesistente"], "", 2, "", /inesistente/);
  prova([], "x".repeat(100000), 1, "", /./);
});

test("HTTP: client su loopback, status non riusciti, JSON e cancellazione", (t) => {
  const { cwd, go } = progetto(t, "Servizi HTTP e JSON in Go", ["catalogo.go", "catalogo_test.go"]);
  scrivi(cwd, "limiti_test.go", `package catalogo
import ("context"; "errors"; "net/http"; "net/http/httptest"; "testing")
func TestLimitiHTTP(t *testing.T) {
    h := rotte()
    for _, c := range []struct{ metodo, url string; status int }{
        {"GET", "/libri/42", 200}, {"GET", "/libri/0", 404}, {"POST", "/libri/42", 405},
    } {
        w := httptest.NewRecorder()
        h.ServeHTTP(w, httptest.NewRequest(c.metodo, c.url, nil))
        if w.Code != c.status { t.Fatal(c, w.Code) }
        if c.status == 200 && w.Header().Get("Content-Type") != "application/json" { t.Fatal(w.Header()) }
    }
    s := httptest.NewServer(h); defer s.Close()
    if _, err := leggi(context.Background(), s.Client(), s.URL+"/libri/0"); err == nil || err.Error() != "lettura scheda: HTTP 404" { t.Fatal(err) }
    ctx, cancel := context.WithCancel(context.Background()); cancel()
    if _, err := leggi(ctx, s.Client(), s.URL+"/libri/42"); !errors.Is(err, context.Canceled) { t.Fatal(err) }
    rotto := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request){ w.Write([]byte("{")) })); defer rotto.Close()
    if _, err := leggi(context.Background(), rotto.Client(), rotto.URL); err == nil { t.Fatal("JSON non valido accettato") }
}`);
  go("test", "-count=1", "-timeout=20s", ".");
});

test("SQLite: commit e rollback su un database temporaneo reale", {
  skip: process.env.APPUNTI_GO_SQLITE !== "1" && "abilitare APPUNTI_GO_SQLITE=1 per il driver esterno",
}, (t) => {
  const nota = "Pool SQL e transazioni in Go";
  const { go } = progetto(t, nota, ["prestito.go", "prestito_test.go"], {
    GOPROXY: process.env.GOPROXY || "https://proxy.golang.org",
  });
  const [dipendenza] = blocchiDiCodice(nota, "sh").map(comandoGo);
  go(...dipendenza);
  go("mod", "verify");
  assert.match(go("test", "-v", "-count=1", "."), /PASS: TestPrestitoAtomico/);
});

test("Ripiani: tabella, sottotest selezionato, esempio e breve fuzzing", (t) => {
  const { go } = progetto(t, "Test tabellari, esempi e fuzzing in Go", ["ripiano.go", "ripiano_test.go"]);
  const tutti = go("test", "-v", "-count=1", ".");
  for (const nome of ["TestLeggiRipiano", "ExampleLeggiRipiano", "FuzzLeggiRipiano"]) {
    assert.ok(tutti.includes("PASS: " + nome), tutti);
  }
  const uno = go("test", "-v", "-run", "^TestLeggiRipiano$/^massimo$", ".");
  assert.match(uno, /PASS: TestLeggiRipiano\/massimo/);
  assert.doesNotMatch(uno, /PASS: TestLeggiRipiano\/minimo/);
  assert.match(go("test", "-fuzz", "^FuzzLeggiRipiano$", "-fuzztime=3s", "-parallel=2", "."), /PASS/);
});

test("Promemoria Go: strumenti, package, moduli e anteprima di tidy", (t) => {
  const { goIn, cwd } = ambiente(t);
  const nota = "Dipendenze e versioni dei moduli in Go";
  const [libInit, appInit, replace, require] = blocchiDiCodice(nota, "sh").map(comandoGo);
  const [lib, app] = blocchiDiCodice(nota, "go");
  scrivi(cwd, "etichette/etichette.go", lib);
  scrivi(cwd, "app/main.go", app);
  goIn("etichette", ...libInit);
  for (const args of [appInit, replace, require]) goIn("app", ...args);
  const [packageList, moduleList, diff, tidy] = blocchiPromemoria("Comandi del modulo", "sh")
    .slice(-4).map(comandoGo);
  const esegui = (args) => goIn("app", ...args);
  assert.equal(esegui(packageList), "example.org/catalogo");
  assert.match(esegui(moduleList), /example\.org\/etichette v1\.2\.0 =>/);
  scrivi(cwd, "app/main.go", "package main\nfunc main() {}");
  const mod = () => readFileSync(join(cwd, "app/go.mod"), "utf8");
  const prima = mod();
  assert.throws(() => esegui(diff), (e) => e.status > 0 && /-require example\.org\/etichette/.test(e.stdout));
  assert.equal(mod(), prima);
  esegui(tidy);
  assert.doesNotMatch(mod(), /require example\.org\/etichette/);
  assert.equal(esegui(diff), "");
});

test("Promemoria Go: strumenti, benchmark e profili CPU e memoria", (t) => {
  const { go } = progetto(t, "Benchmark, profiling e distribuzione in Go", ["main.go", "riga_test.go"]);
  const [misura, profila, cpu, mem] = blocchiPromemoria("Benchmark e profili", "sh")
    .map((r) => comandoGo(r).map((a) => a.replace(/^'([^']*)'$/, "$1")));
  const output = go(...misura);
  for (const n of [8, 256]) {
    const righe = output.split("\n").filter((r) => r.startsWith("BenchmarkRiga/" + n + "-"));
    assert.equal(righe.length, 3);
    for (const r of righe) assert.match(r, /ns\/op.*B\/op.*allocs\/op/);
  }
  const selezione = go(...profila);
  assert.match(selezione, /BenchmarkRiga\/256/);
  assert.doesNotMatch(selezione, /BenchmarkRiga\/8/);
  assert.match(go(...cpu), /Type: cpu/);
  assert.match(go(...mem), /Type: alloc_space/);
});

test("Promemoria Go: strumenti, binario locale e target Linux da PowerShell", {
  skip: process.platform !== "win32" && "Esempio per Windows PowerShell",
}, (t) => {
  const titolo = "Build e verifica dei binari";
  const { cwd, go, run } = progetto(t, "Benchmark, profiling e distribuzione in Go", ["main.go", "riga_test.go"]);
  const [build, metadati] = blocchiPromemoria(titolo, "sh").map(comandoGo);
  const [avvio, cross] = blocchiPromemoria(titolo, "powershell");
  go(...build);
  const [bin, ...argomenti] = avvio.split(" ");
  assert.equal(bin, ".\\catalogo.exe");
  assert.equal(run(join(cwd, bin), argomenti), "Reti | Rust");
  // Il processo PowerShell usa la stessa toolchain delle altre prove anche fuori dal PATH.
  const prefisso = process.env.APPUNTI_GO_BIN
    ? "$env:Path = (Split-Path -LiteralPath $env:APPUNTI_GO_BIN) + ';' + $env:Path\n" : "";
  run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", prefisso + cross + "\nexit $LASTEXITCODE"]);
  const info = go(...metadati);
  for (const target of ["GOOS=linux", "GOARCH=amd64", "CGO_ENABLED=0"]) assert.ok(info.includes(target));
});

test("Memoria Go: valore restituito ed escape analysis del compilatore", (t) => {
  const nota = "Stack, heap ed escape analysis in Go";
  const { cwd, env, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  const r = spawnSync(process.env.APPUNTI_GO_BIN || "go", ["build", "-gcflags=-m=2", "."],
    { cwd, env, encoding: "utf8", timeout: 120_000 });
  assert.ifError(r.error);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /p does not escape/);
  assert.match(r.stderr, /numero escapes to heap|moved to heap: numero/);
});

test("Memoria Go: metriche del GC con un ciclo completato", (t) => {
  const { cwd, go } = ambiente(t, { GOGC: "100", GOMEMLIMIT: "128MiB" });
  go("mod", "init", "example.org/memoria");
  scrivi(cwd, "main.go", esempio("Garbage collector e limiti di memoria in Go"));
  go("vet", "./...");
  const righe = go("run", ".").split("\n");
  assert.equal(righe.length, 3);
  const attese = ["/gc/heap/live:bytes", "/gc/heap/goal:bytes", "/gc/cycles/total:gc-cycles"];
  righe.forEach((riga, i) => {
    const [nome, valore] = riga.split(" = ");
    assert.equal(nome, attese[i]);
    assert.match(valore, /^[1-9]\d*$/);
  });
});

test("Memoria Go: sottoslice o copia, stesse chiavi e due profili heap reali", (t) => {
  const { cwd, go } = modulo(t, "Diagnosticare la memoria trattenuta in Go");
  scrivi(cwd, "chiave_test.go", `package main
import ("bytes"; "testing")
func TestChiave(t *testing.T) {
    r := []byte("ID-A resto del record")
    vista, copia := chiave(r, false), chiave(r, true)
    if cap(vista) != 4 || !bytes.Equal(vista, copia) { t.Fatal(vista, copia) }
    r[3] = 'Z'
    if string(vista) != "ID-Z" || string(copia) != "ID-A" { t.Fatal(vista, copia) }
}
func TestTutteLeChiavi(t *testing.T) {
    a, b := importa(false), importa(true)
    if len(a) != 12 || len(b) != 12 { t.Fatal(len(a), len(b)) }
    for i := range a {
        attesa := []byte{'I','D','-',byte('A'+i)}
        if !bytes.Equal(a[i], attesa) || !bytes.Equal(b[i], attesa) { t.Fatal(i, a[i], b[i]) }
    }
}`);
  go("vet", "./...");
  go("test", "-count=1", ".");
  const comandi = blocchiPromemoria("Distinguere allocazioni e memoria trattenuta", "sh");
  assert.equal(comandi.length, 5);
  const [vista, copia, vivoVista, vivoCopia, allocCopia] = comandi.map(c => go(...comandoGo(c)));
  assert.equal(vista, "12 chiavi: ID-A ... ID-L");
  assert.equal(copia, vista);
  for (const p of [vivoVista, vivoCopia]) assert.match(p, /Type: inuse_space/);
  assert.match(allocCopia, /Type: alloc_space/);
  function byteVivi(file) {
    const profilo = go("tool", "pprof", "-top", "-unit=bytes", "-sample_index=inuse_space", file);
    const totale = profilo.match(/\bof ([\d.]+)B total/);
    assert.ok(totale, profilo);
    return Number(totale[1]);
  }
  const prima = byteVivi("vista.pprof"), dopo = byteVivi("copia.pprof");
  assert.ok(prima - dopo > 6 * 1024 ** 2, `vista=${prima}, copia=${dopo}`);
  t.diagnostic(`Heap in uso nell'esperimento: vista=${prima} B, copia=${dopo} B`);
});

test("Prestazioni: benchmark, profili leggibili e binario per il target richiesto", (t) => {
  const nota = "Benchmark, profiling e distribuzione in Go";
  const file = ["main.go", "riga_test.go"];
  const { go, run, cwd } = progetto(t, nota, file);
  go("test", ".");
  const misure = go("test", "-run", "^$", "-bench", "^BenchmarkRiga$", "-benchmem", "-benchtime=100ms", ".");
  for (const carico of [8, 256]) assert.ok(misure.includes("BenchmarkRiga/" + carico));
  assert.match(misure, /allocs\/op/);
  go("test", "-run", "^$", "-bench", "^BenchmarkRiga$/^256$", "-benchtime=2s",
    "-cpuprofile=cpu.pprof", "-memprofile=mem.pprof", ".");
  assert.match(go("tool", "pprof", "-top", "cpu.pprof"), /Type: cpu/);
  assert.match(go("tool", "pprof", "-top", "-sample_index=alloc_space", "mem.pprof"), /Type: alloc_space/);
  const bin = join(cwd, process.platform === "win32" ? "etichette.exe" : "etichette");
  go("build", "-o", bin, ".");
  assert.equal(run(bin, ["Reti", "Rust"]), "Reti | Rust");
  const target = progetto(t, nota, file, { CGO_ENABLED: "0", GOOS: "linux", GOARCH: "amd64" });
  target.go("build", "-trimpath", "-o", "catalogo-linux-amd64", ".");
  const info = target.go("version", "-m", "catalogo-linux-amd64");
  assert.match(info, /GOOS=linux/);
  assert.match(info, /GOARCH=amd64/);
});

test("Package: import valido, nome non esportato e confine internal annidato", (t) => {
  const nota = "Package, import e directory internal in Go";
  const { cwd, go } = ambiente(t);
  const [init, avvio] = blocchiDiCodice(nota, "sh").map(comandoGo);
  const [libreria, comando] = blocchiDiCodice(nota, "go");
  go(...init);
  scrivi(cwd, "internal/catalogo/titoli.go", libreria);
  scrivi(cwd, "cmd/elenco/main.go", comando);
  assert.equal(go(...avvio), esempio(nota, "text"));
  scrivi(cwd, "cmd/elenco/main.go", comando.replace("catalogo.Titolo", "catalogo.pulisci"));
  assert.throws(() => go(...avvio), (e) => /pulisci/.test(e.stderr));
  scrivi(cwd, "cmd/elenco/internal/catalogo/titoli.go", libreria);
  scrivi(cwd, "cmd/report/main.go", comando.replace("/internal/", "/cmd/elenco/internal/"));
  assert.throws(() => go("build", "./cmd/report"), (e) => /use of internal package .* not allowed/.test(e.stderr));
});

test("Moduli: tidy, versione selezionata e replace locale senza go.sum", (t) => {
  const nota = "Dipendenze e versioni dei moduli in Go";
  const { cwd, goIn } = ambiente(t);
  const [libInit, appInit, replace, require, tidy, avvio, lista] = blocchiDiCodice(nota, "sh").map(comandoGo);
  const [libreria, comando] = blocchiDiCodice(nota, "go");
  scrivi(cwd, "etichette/etichetta.go", libreria);
  scrivi(cwd, "app/main.go", comando);
  goIn("etichette", ...libInit);
  for (const args of [appInit, replace, require, tidy]) goIn("app", ...args);
  assert.equal(goIn("app", ...avvio), esempio(nota, "text"));
  assert.match(goIn("app", ...lista), /example\.org\/etichette v1\.2\.0 => \.\.[/\\]etichette/);
  assert.equal(existsSync(join(cwd, "app/go.sum")), false);
  scrivi(cwd, "app/main.go", "package main\nfunc main() {}");
  goIn("app", ...tidy);
  assert.doesNotMatch(readFileSync(join(cwd, "app/go.mod"), "utf8"), /require example\.org\/etichette/);
});

test("Receiver: il puntatore soddisfa l'interfaccia, il valore no", (t) => {
  const nota = "Metodi, receiver e interfacce in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "main.go", esempio(nota).replaceAll("alBanco(&m)", "alBanco(m)"));
  assert.throws(() => go("build", "."), (e) => /pointer receiver/.test(e.stderr));
});

test("Errori: Is e As raggiungono la causa solo con il wrapping", (t) => {
  const nota = "Gestione e wrapping degli errori in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "main.go", esempio(nota).replace("%w", "%v"));
  assert.equal(go("run", "."), "Reti\nnon trovato: false");
});

test("Risorse: ordine dei defer e chiusura sia sul successo sia su EOF", (t) => {
  const nota = "Risorse, defer, panic e recover in Go";
  const { cwd, go } = modulo(t, nota);
  go("vet", "./...");
  assert.equal(go("run", "."), esempio(nota, "text"));
  scrivi(cwd, "main_test.go", `package main
import ("testing"; "testing/fstest"; "io/fs"; "io"; "errors")
type tracciato struct { fs.File; chiusure *int }
func (f tracciato) Close() error { (*f.chiusure)++; return f.File.Close() }
type archivio struct { fs.FS; chiusure int }
func (a *archivio) Open(nome string) (fs.File, error) {
    f, err := a.FS.Open(nome)
    if err != nil { return nil, err }
    return tracciato{f, &a.chiusure}, nil
}
func TestChiude(t *testing.T) {
    a := &archivio{FS: fstest.MapFS{"ok": {Data: []byte("R")}, "vuoto": {}}}
    for _, c := range []struct{ nome string; err error; chiusure int }{
        {"ok", nil, 1}, {"vuoto", io.EOF, 2}, {"assente", fs.ErrNotExist, 2},
    } {
        _, err := primoByte(a, c.nome)
        if !errors.Is(err, c.err) || a.chiusure != c.chiusure { t.Fatalf("%s: %v, chiusure=%d", c.nome, err, a.chiusure) }
    }
}`);
  go("test", "-count=1", ".");
});
