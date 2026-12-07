// Command seed-modcache fills the gno module cache ($GNOHOME/pkg/mod) with
// packages read from a local examples directory, using gno's own
// examplespkgfetcher and DownloadPackageToCache. It lets `gno lint` and
// `gno test` resolve on-chain dependencies (gno.land/p/nt/avl/v0, ...) without
// network access to a gno.land RPC node.
//
// It is copied into a gnolang/gno checkout and run with `go run` from there by
// toolchain/install-gno.sh, so it builds against the same gno version.
package main

import (
	"bufio"
	"flag"
	"fmt"
	"os"
	"strings"

	"github.com/gnolang/gno/gnovm/pkg/packages"
	"github.com/gnolang/gno/gnovm/pkg/packages/pkgdownload/examplespkgfetcher"
)

func main() {
	examples := flag.String("examples", "", "path to an examples/ directory (gnolang/gno checkout)")
	list := flag.String("list", "", "file with one package path per line (# comments allowed)")
	flag.Parse()
	if *examples == "" || *list == "" {
		fmt.Fprintln(os.Stderr, "usage: seed-modcache -examples <dir> -list <file>")
		os.Exit(2)
	}

	f, err := os.Open(*list)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer f.Close()

	fetcher := examplespkgfetcher.New(*examples)
	ok, failed := 0, 0
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if err := packages.DownloadPackageToCache(os.Stdout, line, fetcher); err != nil {
			fmt.Fprintf(os.Stderr, "seed %s: %v\n", line, err)
			failed++
			continue
		}
		ok++
	}
	fmt.Printf("seeded %d packages (%d failed)\n", ok, failed)
	if failed > 0 {
		os.Exit(1)
	}
}
