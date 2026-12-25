import { useMemo, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Download,
  FileSpreadsheet,
  IdCard,
  PencilLine,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { playerColors } from "@/components/PlayerIdentity";
import { PlayerGrid } from "./PlayerGrid";
import { HistoryPanel, HistoryDialog } from "./History";
import { iplPlayers, isIPL, currency } from "@/data/ipl";
import {leagueMoney} from "./model";
import { baseline, catalogueGroups, visibleInAuction } from "@/lib/platform";


import type { Player, PlayerRole } from "@/types/auction";
import {
  identity,
  limits,
  money,
  roles,
  roleList,
  useDesk,
  type Popup,
} from "./model";
import { Actions, Badge, ModalBox, PanelTitle, Photo } from "./ui";

const {visible:pslCatalogue}=catalogueGroups(baseline);

const styles = [
  "Right-arm fast",
  "Right-arm medium",
  "Left-arm fast",
  "Left-arm medium",
  "Offbreak",
  "Legbreak",
  "Slow left-arm orthodox",
  "Left-arm wrist spin",
];
const shots = "image/jpeg,image/png,image/webp";
function CatalogueTitle() {
  const ipl = isIPL(useDesk().room.settings);
  const custom=useDesk().catalogue;
  const catalogue=ipl?iplPlayers:custom || pslCatalogue;
  return (
    <span className="ad-line">
      <span className="ad-stack">
        {catalogue.slice(0, 3).map((p) => (
          <Photo key={p.id} p={p} />
        ))}
        {catalogue.length>3 && <Badge>+{catalogue.length - 3}</Badge>}
      </span>
      <span>
        <strong>{ipl?"TATA IPL 2027":"HBL PSL 12"}</strong>
        <small>
          {catalogue.length} players ·{" "}
          {catalogue.filter((p) => p.photoUrl).length} photos
        </small>
      </span>
    </span>
  );
}
function entry(p: Player, money: (n:number)=>string) {
  return (
    <>
      <Photo p={p} />
      <span className="ad-grow">
        <strong>{p.name}</strong>
        <small>
          {roles[p.primaryRole]} {p.primaryRole} · {p.nationality}{" "}
          {p.isOverseas ? "✈" : p.isUncapped ? <span className="hp-uncapped">✦ Uncapped</span> : ""}
        </small>
        {p.lastPSLTeam && (
          <small>
            Previous · {p.lastPSLTeam}{" "}
            {p.lastPSLPrice ? money(p.lastPSLPrice) : ""}
          </small>
        )}
      </span>
      <b>{money(p.basePrice)}</b>
    </>
  );
}
function Browser() {
  const {
    room: { players, settings },
    save,
    locked,
  } = useDesk();
  const ipl = isIPL(settings);
  const custom=useDesk().catalogue;
  const catalogue=ipl?iplPlayers:custom || pslCatalogue;
  const pool = useMemo(()=>{
    const existing = new Set(players.map(identity));
    return catalogue.filter((p) => !existing.has(identity(p)));
  },[players,catalogue]);
  const [query, search] = useState("");
  const [role, filter] = useState<PlayerRole | "All">("All");
  const [limit,more]=useState(36);
  const [marked, tick] = useState(
    () =>
      new Set(pool.map((p) => p.id)),
  );
  const filtered = useMemo(()=>{
    const needle=query.toLowerCase().trim();
    return pool.filter(p => (role==="All" || p.primaryRole===role) &&
      (!needle || (p.name+" "+p.nationality).toLowerCase().includes(needle)));
  },[pool,role,query]);
  const select = (items: Player[], yes: boolean) => {
    const next = new Set(marked);
    items.forEach((p) => (yes ? next.add(p.id) : next.delete(p.id)));
    tick(next);
  };
  const add = () => {
    const tiers = limits(settings).tiers;
    const existingIds=new Set(players.map(row=>row.id));
    const rows = pool
      .filter((p) => marked.has(p.id))
      .map((p) => {
        const basePrice = tiers.reduce(
          (best, t) =>
            Math.abs(t.price - p.basePrice) < Math.abs(best - p.basePrice)
              ? t.price
              : best,
          tiers[0].price,
        );
        return {
          ...p,
          id: existingIds.has(p.id)
            ? crypto.randomUUID()
            : p.id,
          basePrice,
          currentPrice: basePrice,
        };
      });
    save({ players: [...players, ...rows] });
  };
  return (
    <>
      <div className="ad-wrap ad-search">
        <input
          type="search"
          aria-label="Search name or country"
          placeholder="Search name or country"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="ad-btn"
          onClick={() => tick(new Set(pool.map((p) => p.id)))}
        >
          {ipl?"IPL · "+iplPlayers.length:"PSL · "+catalogue.length}
        </button>
        <button className="ad-btn" onClick={() => select(filtered, true)}>
          ✓ Tick all
        </button>
        <button className="ad-btn" onClick={() => select(filtered, false)}>
          − Untick all
        </button>
      </div>
      <div className="ad-wrap ad-filters">
        {(["All", ...roleList] as const).map((r) => (
          <button key={r} aria-pressed={role === r} onClick={() => filter(r)}>
            {r === "All"
              ? "All"
              : roles[r] +
                " " +
                (r === "Wicketkeeper" ? "Keepers" : r + "s")}{" "}
            <Badge>
              {r === "All"
                ? pool.length
                : pool.filter((p) => p.primaryRole === r).length}
            </Badge>
          </button>
        ))}
      </div>
      <strong>
        ✓ {marked.size} of {pool.length} ticked
      </strong>
      <div className="ad-list">
        <small>
          NEW TO THIS AUCTION <Badge>{pool.length}</Badge>
        </small>
        {!filtered.length && (
          <p className="ad-empty">
            {!pool.length
              ? "All catalogue players are already in the auction."
              : "No matching players."}
          </p>
        )}
        {filtered.slice(0,limit).map((p) => (
          <label className="ad-line ad-row hd-sweep hd-player-card" style={playerColors(p)} key={p.id}>
            <input
              type="checkbox"
              checked={marked.has(p.id)}
              onChange={(e) => select([p], e.target.checked)}
            />
            {entry(p,leagueMoney(settings))}
          </label>
        ))}
        {filtered.length>limit && <button className="ad-btn" onClick={()=>more(n=>n+36)}>Show more · {filtered.length-limit} left</button>}
      </div>
      <Actions
        label={"Import " + marked.size + " players"}
        disabled={!marked.size || locked}
        onSave={add}
      />
    </>
  );
}
export function Pool() {
  const {
    room: { players: allPlayers },
    defaults,
    show,
    locked,
  } = useDesk();
  const players=useMemo(()=>allPlayers.filter(p=>visibleInAuction(p) &&
    (p.status!=="upcoming" || !defaults?.hidden.includes(p.id))),[allPlayers,defaults]);
  return (
    <>
      <HistoryPanel />
      <PanelTitle title="Players" count={players.length}>
        {!!players.length && (
          <button
            className="ad-btn ad-danger"
            disabled={locked}
            onClick={() => show("clearPool")}
          >
            <Trash2 />
            Delete player catalogue
          </button>
        )}
        <button
          className="ad-btn ad-go"
          disabled={locked}
          onClick={() => show("catalogue")}
        >
          <IdCard />
          Add from a player catalogue
        </button>
        <button
          className="ad-btn"
          disabled={locked}
          onClick={() => show("import")}
        >
          <Upload />
          Import Excel or CSV
        </button>
        <button
          className="ad-btn"
          disabled={locked}
          onClick={() => show("player")}
        >
          <Plus />
          Add player
        </button>
        {!!players.length && (
          <button
            className="ad-btn"
            disabled={locked}
            onClick={() => show("photos")}
          >
            <Camera />
            Upload photos
          </button>
        )}
      </PanelTitle>
      {players.length ? (
        <PlayerGrid
          players={players}
          action={(p) => (
            <button
              disabled={locked || p.status !== "upcoming"}
              aria-label={"Edit " + p.name}
              onClick={() => show("player", { player: p })}
            >
              <PencilLine />
            </button>
          )}
        />
      ) : (
        <section className="ad-inset ad-first">
          <h2>
            <IdCard />
            Start with a player catalogue
          </h2>
          <button
            className="ad-line ad-inset"
            disabled={locked}
            onClick={() => show("catalogue")}
          >
            <CatalogueTitle />
            <ArrowRight />
          </button>
          <p>
            or{" "}
            <button disabled={locked} onClick={() => show("import")}>
              import an Excel or CSV file
            </button>{" "}
            ·{" "}
            <button disabled={locked} onClick={() => show("player")}>
              add one player
            </button>
          </p>
        </section>
      )}
    </>
  );
}

async function readPhoto(file: File) {
  if (!shots.split(",").includes(file.type) || file.size > 4 * 1024 * 1024)
    throw Error("Choose a JPG, PNG or WebP under 4 MB.");
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/webp", 0.82);
}
function PlayerForm({ player }: { player?: Player }) {
  const {
    room: { players, settings },
    save,
    notice,
  } = useDesk();
  const money=leagueMoney(settings);
  const [name, setName] = useState(player?.name || "");
  const [role, setRole] = useState<PlayerRole>(player?.primaryRole || "Batter");
  const [country, setCountry] = useState(player?.nationality || "");
  const [hand, setHand] = useState(player?.battingStyle || "");
  const [style, setStyle] = useState(player?.bowlingStyle || "");
  const [uncapped, setUncapped] = useState(!!player?.isUncapped);
  const [price, setPrice] = useState(player?.basePrice || 0);
  const [photo, setPhoto] = useState(player?.photoUrl || "");
  const [busy, setBusy] = useState(false);
  const [remove, confirmRemove] = useState(false);
  const submit = async (another = false) => {
    if (!name.trim() || !country.trim() || !price)
      return notice("Enter the player’s name, country and base price.");
    const p: Player = {
      age: 0,
      category:
        price >= 42e6
          ? "Platinum"
          : price >= 22e6
            ? "Diamond"
            : price >= 11e6
              ? "Gold"
              : "Silver",
      id: crypto.randomUUID(),
      ...player,
      name: name.trim(),
      primaryRole: role,
      nationality: country.trim(),
      isUncapped: uncapped,
      capStatusEdited: true,
      isOverseas: !(isIPL(settings)?/^ind(ia)?$/i:/^pak(istan)?$/i).test(country.trim()),
      basePrice: price,
      currentPrice: price,
      battingStyle: hand,
      bowlingStyle: style,
      photoUrl: photo,
      status: "upcoming",
    };
    if (players.some((v) => v.id !== p.id && identity(v) === identity(p)))
      return notice("This player is already in the pool.");
    await save(
      {
        players: player
          ? players.map((v) => (v.id === p.id ? p : v))
          : [...players, p],
      },
      another,
    );
    if (another) {
      setName("");
      setCountry("");
      setPhoto("");
      setPrice(0);
      setRole("Batter");
      setUncapped(false);
      setHand("");
      setStyle("");
      document.getElementById("ad-player-name")?.focus();
    }
  };
  return (
    <ModalBox title={player ? "Edit player" : "Add player"}>
      <label className="ad-field">
        Full name
        <input
          id="ad-player-name"
          data-focus
          maxLength={90}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <strong>Role</strong>
      <div className="ad-roles">
        {roleList.map((r) => (
          <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}>
            <span>{roles[r]}</span>
            {r}
          </button>
        ))}
      </div>
      <div className="ad-duo">
        <label className="ad-field">
          Country
          <input value={country} onChange={(e) => setCountry(e.target.value)} />
          <small>{isIPL(settings)?"India":"Pakistan"} is local. Any other country is overseas.</small>
        </label>
        <div className="ad-field">
          🌟 Uncapped player
          <button
            className="ad-btn"
            role="switch"
            aria-label="Uncapped player"
            aria-checked={uncapped}
            onClick={() => setUncapped(!uncapped)}
          >
            {uncapped ? "Yes" : "No"}
          </button>
        </div>
        <div className="ad-field">
          Batting hand (optional)
          <div className="ad-wrap ad-segments">
            {["", "Right", "Left"].map((h) => (
              <button
                key={h}
                aria-pressed={hand.startsWith(h) && (!!h || !hand)}
                onClick={() => setHand(h)}
              >
                {h || "Not set"}
              </button>
            ))}
          </div>
        </div>
        <label className="ad-field">
          Bowling style (optional)
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">Not set</option>
            {Array.from(new Set([...styles, style]))
              .filter(Boolean)
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </select>
        </label>
      </div>
      <label className="ad-field">
        Base price
        <select value={price} onChange={(e) => setPrice(+e.target.value)}>
          <option value={0}>Choose a base price</option>
          {limits(settings).tiers.map((t) => (
            <option value={t.price} key={t.price}>
              {money(t.price)}
            </option>
          ))}
        </select>
        <small>From the base prices in Rules</small>
      </label>
      <strong>Player photo (optional)</strong>
      <div className="ad-line">
        <label className="ad-btn">
          <Camera />
          Choose photo
          <input
            className="sr-only"
            type="file"
            accept={shots}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              try {
                setPhoto(await readPhoto(file));
              } catch {
                notice("Choose a valid JPG, PNG or WebP under 4 MB.");
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {photo ? (
          <img className="ad-face" src={photo} alt="Player preview" />
        ) : (
          <small>JPG, PNG or WebP</small>
        )}
      </div>
      <Actions label="Save player" disabled={busy} onSave={() => submit()}>
        {player ? (
          <button
            className="ad-btn ad-danger"
            onClick={() =>
              remove
                ? save({ players: players.filter((p) => p.id !== player.id) })
                : confirmRemove(true)
            }
          >
            <Trash2 />
            {remove ? "Confirm removal" : "Remove"}
          </button>
        ) : (
          <button
            disabled={busy}
            className="ad-btn"
            onClick={() => submit(true)}
          >
            <Plus />
            Save &amp; add another
          </button>
        )}
      </Actions>
    </ModalBox>
  );
}

function Import({ photos = false }: { photos?: boolean }) {
  const {
    canFillPhoto,
    room: { players, settings },
    save,
    notice,
  } = useDesk();
  const money=leagueMoney(settings);
  const [rows, stage] = useState<Player[]>([]);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("");
  const tiers = limits(settings).tiers;
  const template = async (csv: boolean) => {
    const x = await import("xlsx");
    const book = x.utils.book_new();
    x.utils.book_append_sheet(
      book,
      x.utils.aoa_to_sheet([
        [
          "Name",
          "Role",
          "Country",
          "Base price",
          "Uncapped",
          "Batting hand",
          "Bowling style",
        ],
        [
          "Sample Player",
          "Batter",
          "Pakistan",
          tiers[0].price,
          "No",
          "Right",
          "",
        ],
      ]),
      "Players",
    );
    if (!csv)
      x.utils.book_append_sheet(
        book,
        x.utils.aoa_to_sheet([
          ["Role", "Price ("+currency(settings)+")", "Bowling style"],
          ...Array.from(
            { length: Math.max(tiers.length, styles.length) },
            (_, i) => [roleList[i], tiers[i]?.price, styles[i]],
          ),
        ]),
        "Accepted values",
      );
    x.writeFile(book, "hammerdown-template." + (csv ? "csv" : "xlsx"));
  };
  const read = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    setBusy(true);
    notice("");
    stage([]);
    setLabel("");
    try {
      const next: Player[] = [];
      if (photos) {
        for (const file of Array.from(files)) {
          const key = file.name.replace(/\.[^.]+$/, "").toLowerCase();
          const matches = players.filter(p=>[p.name.toLowerCase(),p.id.toLowerCase()].includes(key));
          const p = matches.length===1 ? matches[0] : undefined;
          if (p && (!canFillPhoto || canFillPhoto(p)) && !next.some(row=>row.id===p.id))
            next.push({ ...p, photoUrl: await readPhoto(file) });
        }
        if (!next.length)
          throw Error(canFillPhoto?"No missing photos matched. Use a new player’s unique ID as the filename.":"Use a unique player name or ID as each filename.");
      } else {
        if (!/\.(csv|xlsx)$/i.test(files[0].name))
          throw Error("Choose an Excel (.xlsx) or CSV file.");
        const { parseUploadedDocument } = await import("@/lib/documentParser");
        const parsed = await parseUploadedDocument(files[0], players);
        if (!parsed.length || parsed.length > 2000)
          throw Error("Choose a file with 1–2,000 players.");
        const names = new Set<string>();
        for (let i = 0; i < parsed.length; i++) {
          const p = parsed[i];
          if (
            p.hasErrors ||
            names.has(p.name.toLowerCase()) ||
            !tiers.some((t) => t.price === p.basePrice)
          )
            throw Error(
              "Row " +
                (i + 2) +
                " · " +
                (p.errorMessages?.[0] ||
                  "Check for duplicate names and use a base price from Rules."),
            );
          names.add(p.name.toLowerCase());
          next.push({
            id: crypto.randomUUID(),
            name: p.name,
            nationality: p.nationality,
            category: p.category,
            primaryRole: p.role,
            isOverseas: isIPL(settings)?!/^ind(ia)?$/i.test(p.nationality):p.isOverseas,
            isUncapped: p.isUncapped,
            age: p.age,
            battingStyle: p.battingStyle,
            bowlingStyle: p.bowlingStyle,
            basePrice: p.basePrice,
            currentPrice: p.basePrice,
            status: "upcoming",
            photoUrl: "",
          });
        }
      }
      stage(next);
      setLabel(next.length + (photos ? " matching photos" : " players ready"));
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not read the file.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <ModalBox wide title={photos ? "Upload photos" : "Import Excel or CSV"}>
      {photos && canFillPhoto && <p>Use the player's ID as the filename. Profiles with existing photos are skipped.</p>}
      <div className={photos ? "" : "ad-upload"}>
        <label
          className="ad-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            read(e.dataTransfer.files);
          }}
        >
          <input
            className="sr-only"
            type="file"
            multiple={photos}
            accept={photos ? shots : ".csv,.xlsx"}
            onChange={(e) => read(e.target.files)}
          />
          <Upload />
          <strong>
            {busy
              ? "Reading…"
              : label ||
                (photos
                  ? "Choose player photos"
                  : "Choose an Excel or CSV file")}
          </strong>
          <small>
            {photos
              ? "Name each JPG, PNG or WebP after the player or their ID."
              : "or drop it here · .xlsx or .csv · up to 2000 players"}
          </small>
        </label>
        {!photos && (
          <div className="ad-inset">
            <h3>
              <FileSpreadsheet />
              Excel template
            </h3>
            <p>Includes the accepted roles, base prices and styles.</p>
            <button className="ad-btn" onClick={() => template(false)}>
              <Download />
              Download template
            </button>
            <button onClick={() => template(true)}>CSV template</button>
          </div>
        )}
      </div>
      {!photos && (
        <details className="ad-inset">
          <summary>Columns and accepted values</summary>
          <p>
            Name, Role, Country, Base price ({currency(settings)}), Uncapped (Yes/No), Batting
            hand, Bowling style
          </p>
          <p>{roleList.join(" · ")}</p>
          <p>{tiers.map((t) => money(t.price)).join(" · ")}</p>
        </details>
      )}
      <Actions
        label={photos ? "Save photos" : "Import players"}
        disabled={busy || !rows.length}
        onSave={() =>
          save({
            players: photos
              ? players.map((p) => rows.find((r) => r.id === p.id) || p)
              : [...players, ...rows],
          })
        }
      />
    </ModalBox>
  );
}
export function PoolDialog({ popup }: { popup: Popup }) {
  const { room, save, locked } = useDesk();
  if (popup.kind.startsWith("history")) return <HistoryDialog popup={popup} />;
  if (popup.kind === "clearPool") {
    const protectedPlayers = room.players.filter((p) => !!p.soldToFranchiseId);
    return (
      <ModalBox title="Delete player catalogue?">
        <p>
          Remove {room.players.length - protectedPlayers.length} unassigned
          players and their photos from {room.settings.name}? Signed players and
          trades stay in place. This cannot be undone.
        </p>
        <Actions
          label="Delete catalogue"
          disabled={locked || protectedPlayers.length === room.players.length}
          onSave={() => save({ players: protectedPlayers })}
        />
      </ModalBox>
    );
  }
  if (popup.kind === "catalogue")
    return (
      <ModalBox wide title="Add from a player catalogue">
        <CatalogueTitle />
        <p>
          Existing players keep their prices. New players use the nearest base
          price from Rules.
        </p>
        <Browser />
      </ModalBox>
    );
  if (popup.kind === "import" || popup.kind === "photos")
    return <Import photos={popup.kind === "photos"} />;
  if (popup.kind === "player") return <PlayerForm player={popup.player} />;
  return null;
}
