"""
Generador pseudoaleatorio determinista Mulberry32 + transformada polar/trigonométrica de Box-Muller.
Implementado exclusivamente con la librería estándar (`math`) y aritmética modular de 32 bits sin signo
(`& 0xFFFFFFFF`) para reproducir exactamente la secuencia del motor original para cualquier semilla entera.
"""

from __future__ import annotations

import math

UINT32_MASK = 0xFFFFFFFF
TWO_POW_32 = 4294967296.0


class Mulberry32RNG:
    """Instancia aislada del generador pseudoaleatorio Mulberry32 + Box-Muller."""

    __slots__ = ("_state", "_spare_gaussian")

    def __init__(self, seed: int = 1) -> None:
        self._state: int = int(seed) & UINT32_MASK
        self._spare_gaussian: float | None = None

    def next(self) -> float:
        """Retorna un número flotante uniforme en [0, 1) con aritmética Mulberry32 de 32 bits."""
        self._state = (self._state + 0x6D2B79F5) & UINT32_MASK
        t = ((self._state ^ (self._state >> 15)) * (1 | self._state)) & UINT32_MASK
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & UINT32_MASK)) & UINT32_MASK) ^ t
        return ((t ^ (t >> 14)) & UINT32_MASK) / TWO_POW_32

    def next_range(self, min_val: float, max_val: float) -> float:
        """Retorna un número flotante uniforme en [min_val, max_val)."""
        return min_val + self.next() * (max_val - min_val)

    def next_int(self, max_exclusive: int) -> int:
        """Retorna un entero uniforme en [0, max_exclusive - 1]."""
        return math.floor(self.next() * max_exclusive)

    def next_gaussian(self, mean: float = 0.0, std: float = 1.0) -> float:
        """
        Retorna una muestra con distribución normal N(mean, std^2)
        empleando la transformada polar/trigonométrica de Box-Muller con caché del par ortogonal.
        """
        if self._spare_gaussian is not None:
            z1 = self._spare_gaussian
            self._spare_gaussian = None
            return mean + std * z1

        u1 = 0.0
        while u1 <= 1e-12:
            u1 = self.next()
        u2 = self.next()

        radius = math.sqrt(-2.0 * math.log(u1))
        theta = 2.0 * math.pi * u2
        z0 = radius * math.cos(theta)
        self._spare_gaussian = radius * math.sin(theta)

        return mean + std * z0


def create_rng(seed: int = 1) -> Mulberry32RNG:
    """Crea una instancia aislada del generador pseudoaleatorio a partir de una semilla entera."""
    return Mulberry32RNG(seed)
