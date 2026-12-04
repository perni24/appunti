package main

import (
	"fmt"
	"slices"
	"strings"
	"testing"
)

func TestCatalogoBenchmark(t *testing.T) {
	db := preparaCoda(t)
	var totale, attivi int
	if err := db.QueryRow("SELECT count(*), sum(finito=0) FROM import_stato").Scan(&totale, &attivi); err != nil || totale != 10000 || attivi != 100 {
		t.Fatal(totale, attivi, err)
	}
	var attesi []jobCoda
	for p := 9; p >= 0; p-- {
		for i := 100; i <= 10000; i += 100 {
			if (i/100)%10 == p {
				attesi = append(attesi, jobCoda{fmt.Sprintf("job-%05d", i), p, fmt.Sprintf("p%d", i), i % 13})
			}
		}
	}
	for _, file := range []string{"coda.sql", "controllo.sql"} {
		q := testoSQL(t, file)
		got, err := leggiCoda(t.Context(), db, q)
		if err != nil || !slices.Equal(got, attesi) {
			t.Fatal(file, "dati o ordine diversi dal campione atteso", err)
		}
		rows, err := db.Query("EXPLAIN QUERY PLAN " + q)
		if err != nil {
			t.Fatal(err)
		}
		var nodi []string
		for rows.Next() {
			var id, padre, aux int
			var dettaglio string
			if err := rows.Scan(&id, &padre, &aux, &dettaglio); err != nil {
				rows.Close()
				t.Fatal(err)
			}
			nodi = append(nodi, dettaglio)
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		rows.Close()
		piano := strings.Join(nodi, "\n")
		libero := file == "coda.sql"
		if strings.Contains(piano, "import_in_coda") != libero ||
			strings.Contains(piano, "TEMP B-TREE FOR ORDER BY") == libero {
			t.Fatal(file, piano)
		}
	}
}
