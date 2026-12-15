/* Original card charges, drawn for this project. 64x64; "h" shapes are cut-outs. */
(function (root) {
  root.VIcons = {
    ace: '<path d="M32 4c6 11 18 17 18 29a11 11 0 0 1-15 10c0 7 3 12 8 16H21c5-4 8-9 8-16a11 11 0 0 1-15-10C14 21 26 15 32 4z"/><path class="h" d="M32 17l7 19h-4l-1.500-4.500h-3L29 36h-4zm0 7l-1.500 5h3z"/>',
    archer: '<path d="M16 5c26 5 34 37 11 54l-3-4C42 41 37 16 14 10z"/><path d="M15 8l2 0 9 48-2 1z"/><path d="M6 35l36-8-1-5 16 6-13 11-1-5-36 8-5 4-1-6-5-3z"/>',
    assassin: '<path d="M32 3l7 12-3 24h-8l-3-24z"/><path class="h" d="M31 10h2v26h-2z"/><path d="M17 38h30v6H17z"/><path d="M28 44h8v10h-8z"/><circle cx="32" cy="57" r="5"/>',
    builder: '<path d="M13 9h27l9 8v10H40v-4H13z"/><path d="M24 23h9v36h-9z"/><path class="h" d="M24 45h9v2h-9zM24 50h9v2h-9z"/>',
    dragon: '<path d="M7 30C10 14 26 5 45 9l-6 5c10 2 17 9 18 19l-9-4 2 8c-5-4-10-5-15-4l7 6-9 1c5 4 7 10 5 18C27 57 20 49 22 39l-8 6 1-8-9 2z"/><circle class="h" cx="31" cy="21" r="3.500"/><path class="h" d="M10 33l13-3 0 3z"/>',
    farmer: '<path d="M30 26h4v34h-4z"/><path d="M32 3c6 6 6 12 0 18-6-6-6-12 0-18z"/><path d="M34 27c1-9 6-13 14-13 0 9-5 13-14 13zM30 27c-1-9-6-13-14-13 0 9 5 13 14 13zM34 40c1-9 6-13 14-13 0 9-5 13-14 13zM30 40c-1-9-6-13-14-13 0 9 5 13 14 13zM34 53c1-9 6-13 14-13 0 9-5 13-14 13zM30 53c-1-9-6-13-14-13 0 9 5 13 14 13z"/>',
    goblin: '<path d="M2 16l17 7c7-8 19-8 26 0l17-7c-2 11-7 17-14 19-1 14-8 23-16 23s-15-9-16-23C9 33 4 27 2 16z"/><path class="h" d="M20 29l10 5c-3 5-9 3-10-5zM44 29l-10 5c3 5 9 3 10-5zM23 44h18l-3 5-3-3-3 4-3-4-3 3z"/>',
    golem: '<path d="M21 4h22v17H21zM8 23h48v17H44v2H20v-2H8zM6 42h11v14H6zM47 42h11v14H47zM20 44h11v16H20zM33 44h11v16H33z"/><path class="h" d="M26 10h4v4h-4zM34 10h4v4h-4zM28 28h8v7h-8z"/>',
    hero: '<path d="M32 4l7 19h20L43 35l6 20-17-12-17 12 6-20L5 23h20z"/><path class="h" d="M32 19l3 9h9l-7 5 3 9-8-5-8 5 3-9-7-5h9z"/>',
    joker: '<path d="M14 44C8 34 10 24 4 20c9-5 17-1 20 7 0-9 2-16 8-21 6 5 8 12 8 21 3-8 11-12 20-7-6 4-4 14-10 24z"/><path d="M13 47h38v8H13z"/><circle cx="5" cy="23" r="5"/><circle cx="59" cy="23" r="5"/><circle cx="32" cy="7" r="5"/><path class="h" d="M30 26h4v14h-4z"/>',
    king: '<path d="M8 47L4 17l15 12L32 8l13 21 15-12-4 30z"/><path d="M8 50h48v8H8z"/><circle cx="32" cy="8" r="4"/><circle cx="5" cy="16" r="4"/><circle cx="59" cy="16" r="4"/><circle class="h" cx="32" cy="38" r="4"/>',
    knight: '<path d="M32 4c13 0 20 9 20 22v18L36 60h-8L12 44V26C12 13 19 4 32 4z"/><path class="h" d="M16 27h14v5H16zM34 27h14v5H34zM30 36h4v18h-4zM21 39h3v5h-3zM40 39h3v5h-3z"/>',
    merchant: '<path d="M30 6h4v46h-4zM18 54h28v5H18zM8 13h48v4H8z"/><path d="M12 17l10 19H2zM52 17l10 19H42z"/><path class="h" d="M12 23l5 10H7zM52 23l5 10H47z"/><path d="M2 36h20c-2 8-18 8-20 0zM42 36h20c-2 8-18 8-20 0z"/><circle cx="32" cy="8" r="5"/>',
    orc: '<path d="M10 22C12 10 21 5 32 5s20 5 22 17l-2 24c-6 9-13 13-20 13s-14-4-20-13z"/><path class="h" d="M17 22l12 5v4H19zM47 22l-12 5v4h10zM16 42h32v4H16z"/><path d="M19 30l5 14h-9zM45 30l4 14h-9z"/><path class="h" d="M21 47h4v5h-4zM30 47h4v6h-4zM39 47h4v5h-4z"/>',
    priest: '<path d="M27 4h10v13h14v10H37v33H27V27H13V17h14z"/><path class="h" d="M30 8h4v12h13v4H34v31h-4V24H17v-4h13z"/>',
    princess: '<path d="M32 60c-9-9-25-18-25-33C7 12 24 8 32 20 40 8 57 12 57 27c0 15-16 24-25 33z"/><path class="h" d="M20 40l-3-16 8 6 7-11 7 11 8-6-3 16z"/>',
    scout: '<path d="M2 32C12 16 22 11 32 11s20 5 30 21C52 48 42 53 32 53S12 48 2 32z"/><circle class="h" cx="32" cy="32" r="14"/><circle cx="32" cy="32" r="8"/><circle class="h" cx="35" cy="29" r="2.500"/>',
    thief: '<circle cx="19" cy="19" r="15"/><circle class="h" cx="19" cy="19" r="7"/><path d="M27 32l5-5 28 28-5 5-4-4-5 5-5-5 5-5-4-4-4 4-5-5 4-4z"/>',
    warrior: '<path d="M29 4h6v56h-6z"/><path d="M29 10C21 6 12 8 6 16c5 6 5 16 0 23 7 7 17 7 23 2zM35 10c8-4 17-2 23 6-5 6-5 16 0 23-7 7-17 7-23 2z"/><path class="h" d="M24 17h2v17h-2zM38 17h2v17h-2z"/>',
    wizard: '<path d="M30 3c10 4 10 10 6 12l12 31H15z"/><path d="M4 50c14-7 42-7 56 0-10 11-46 11-56 0z"/><path class="h" d="M30 22l2 5 5 0-4 4 2 5-5-3-5 3 2-5-4-4 5 0z"/>',
    bunny: '<path d="M22 4c7 2 9 14 8 24h4c-1-10 1-22 8-24 8 6 5 19 1 27 6 4 8 9 8 14 0 9-8 15-19 15S13 54 13 45c0-5 2-10 8-14-4-8-7-21 1-27z"/><circle class="h" cx="24" cy="43" r="3"/><circle class="h" cx="40" cy="43" r="3"/><path class="h" d="M28 49h8l-4 5z"/>',
    chicken: '<path d="M22 10c0-5 4-7 6-3 2-5 7-5 7 0 5-2 7 2 4 6 5 3 7 8 7 13 5 5 9 10 14 7-1 14-11 22-25 22-15 0-23-9-23-20 0-7 3-11 5-15l-11 1z"/><path d="M28 53h4v8h-4zM38 53h4v8h-4z"/><circle class="h" cx="28" cy="21" r="3"/><path class="h" d="M28 38c6 5 14 4 18-2 0 10-13 14-18 2z"/>',
    pig: '<path d="M8 8l14 6c6-3 14-3 20 0l14-6-2 16c3 4 4 8 4 12 0 13-11 22-26 22S6 49 6 36c0-4 1-8 4-12z"/><ellipse class="h" cx="32" cy="42" rx="13" ry="9"/><ellipse cx="27" cy="42" rx="2.500" ry="4"/><ellipse cx="37" cy="42" rx="2.500" ry="4"/><circle class="h" cx="20" cy="27" r="3"/><circle class="h" cx="44" cy="27" r="3"/>',
    sheep: '<path d="M18 46c-9 1-13-7-9-13-6-6-1-15 7-14 2-10 14-12 19-6 7-5 17 0 16 8 8 1 11 10 5 15 4 7-2 14-9 12-6 6-23 6-29-2z"/><path d="M20 46h6v14h-6zM40 46h6v14h-6z"/><path class="h" d="M11 24c6-4 14-3 18 1 0 10-4 16-9 16s-9-6-9-17z"/><circle cx="17" cy="30" r="2"/><circle cx="24" cy="30" r="2"/>',
    castle: '<path d="M4 12h6v6h5v-6h6v16h6V8h10v20h6V12h6v6h5v-6h6v48H4z"/><path class="h" d="M26 60V48c0-8 12-8 12 0v12zM10 30h5v8h-5zM49 30h5v8h-5zM30 14h4v8h-4z"/>',
    inn: '<path d="M32 5l28 23-4 5-3-2v29H11V31l-3 2-4-5z"/><path class="h" d="M17 34h30v6H17zM17 43h12v11H17zM35 43h12v17H35z"/><path d="M22 43h2v11h-2z"/>',
    tavern: '<path d="M11 18h33v42H11z"/><path d="M44 25h15v27H44v-7h8V32h-8z"/><path d="M8 18c-4-8 5-13 10-9 3-7 14-7 17-1 9-3 15 5 10 10z"/><path class="h" d="M18 26h4v27h-4zM26 26h4v27h-4zM34 26h4v27h-4z"/>',
    tower: '<path d="M14 5h7v6h7V5h8v6h7V5h7v17l-5 5v33H19V27l-5-5z"/><path class="h" d="M27 60V49c0-7 10-7 10 0v11zM30 30h4v10h-4z"/>'
  };
})(this);
